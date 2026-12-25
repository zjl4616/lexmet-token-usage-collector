import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, isAbsolute, join, normalize } from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";

const JSONL_SUFFIX = /\.jsonl(?:\.zst)?$/i;
const JSON_SUFFIX = /\.json$/i;
const MAX_RECORD_LENGTH = 8 * 1024 * 1024;

function tokenCount(...values) {
  for (const value of values) {
    const numeric = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    if (Number.isSafeInteger(numeric) && numeric >= 0) return numeric;
  }
  return undefined;
}

function modelName(...values) {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const model = value.trim();
    if (/^[a-z0-9_][-a-z0-9_.:/@+~]{0,159}$/i.test(model)) return model;
  }
  return "unknown";
}

function identity(...values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Number.isSafeInteger(value)) return String(value);
  }
  return undefined;
}

function usageTime(value, now) {
  if (typeof value === "string" && /^\d{10,13}$/.test(value)) value = Number(value);
  const ms = typeof value === "number"
    ? (value < 1e11 ? value * 1_000 : value)
    : (typeof value === "string" ? Date.parse(value) : NaN);
  if (!Number.isFinite(ms) || ms <= 0 || ms > now || ms > 8.64e15) return null;
  return new Date(ms).toISOString();
}

function detailTokenCount(details, ...names) {
  for (const detail of Array.isArray(details) ? details : [details]) {
    const value = tokenCount(...names.map(name => detail?.[name]));
    if (value !== undefined) return value;
  }
  return undefined;
}

function counts(input, output, read = 0, write = 0, reasoning = 0) {
  const inputTokens = Math.max(input ?? 0, read + write);
  const outputTokens = Math.max(output ?? 0, reasoning);
  const total = inputTokens + outputTokens;
  if (!Number.isSafeInteger(total) || total === 0) return null;
  return { inputTokens, outputTokens, cacheReadTokens: read, cacheWriteTokens: write, reasoningTokens: reasoning };
}

function gemini(entry) {
  if (!["gemini", "assistant", "model"].includes(entry.type ?? entry.role)) return null;
  const summary = entry.tokens;
  const usage = summary ?? entry.usageMetadata ?? entry.usage;
  if (!usage) return null;
  const cache = tokenCount(usage.cached, usage.cachedContentTokenCount, usage.cached_tokens) ?? 0;
  const input = Math.max(tokenCount(usage.input, usage.promptTokenCount, usage.input_tokens) ?? 0, cache);
  const output = tokenCount(usage.output, usage.candidatesTokenCount, usage.output_tokens) ?? 0;
  const reasoning = tokenCount(usage.thoughts, usage.thoughtsTokenCount, usage.reasoning_tokens) ?? 0;
  const tool = tokenCount(usage.tool, usage.toolUsePromptTokenCount) ?? 0;
  const total = tokenCount(usage.total, usage.totalTokenCount, usage.total_tokens);
  const combined = input + output;
  // Older session summaries and raw API metadata can represent thoughts separately.
  const thoughtsSeparate = total !== undefined
    ? total !== combined && (total === combined + reasoning || total === combined + reasoning + tool)
    : !summary && usage.candidatesTokenCount !== undefined;
  const fullOutput = thoughtsSeparate ? output + reasoning : Math.max(output, reasoning);
  const fullInput = tool && total === input + fullOutput + tool ? input + tool : input;
  return {
    id: identity(entry.id, entry.messageId),
    model: modelName(entry.model, entry.modelVersion),
    time: entry.timestamp ?? entry.createTime,
    tokens: counts(fullInput, fullOutput, cache, 0, reasoning),
  };
}

function workBuddy(entry) {
  const message = entry.message;
  const provider = entry.providerData;
  const role = entry.role ?? message?.role;
  const status = entry.status ?? message?.status ?? entry.state ?? message?.state;
  const completed = ["complete", "completed", "success"].includes(String(status).toLowerCase())
    || (status == null && (entry.completedAt != null || entry.completed_at != null));
  if (entry.type !== "function_call"
    && !(entry.type === "message" && ["assistant", "assistant_message"].includes(role) && completed)) return null;

  const usage = provider?.usage ?? message?.usage;
  const raw = provider?.rawUsage;
  if (!usage && !raw) return null;
  const inputDetails = usage?.input_details ?? usage?.inputDetails ?? usage?.inputTokensDetails
    ?? raw?.prompt_tokens_details;
  const outputDetails = usage?.output_details ?? usage?.outputDetails ?? usage?.outputTokensDetails
    ?? raw?.completion_tokens_details;
  const cacheRead = detailTokenCount(inputDetails, "cached_tokens", "cachedTokens")
    ?? tokenCount(usage?.cachedInputTokens, usage?.cache_read_input_tokens, usage?.cacheReadInputTokens,
      raw?.prompt_cache_hit_tokens, raw?.cache_read_input_tokens) ?? 0;
  const cacheWrite = tokenCount(usage?.cache_creation_input_tokens, usage?.cacheWriteInputTokens,
    raw?.cache_creation_input_tokens) ?? 0;
  const cacheMiss = tokenCount(raw?.prompt_cache_miss_tokens);
  const input = cacheMiss !== undefined && (cacheMiss > 0 || raw?.prompt_cache_hit_tokens != null)
    ? cacheMiss + cacheRead
    : tokenCount(usage?.inputTokens, usage?.input_tokens, raw?.prompt_tokens) ?? cacheRead + cacheWrite;
  const output = tokenCount(usage?.outputTokens, usage?.output_tokens, raw?.completion_tokens);
  const reasoning = detailTokenCount(outputDetails, "reasoning_tokens", "reasoningTokens")
    ?? tokenCount(usage?.reasoningOutputTokens, usage?.completion_thinking_tokens, usage?.reasoning_tokens,
      usage?.reasoningTokens, raw?.completion_thinking_tokens) ?? 0;
  return {
    id: identity(entry.id, provider?.messageId, message?.id),
    model: modelName(provider?.requestModelId, entry.requestModelName, provider?.requestModelName,
      provider?.model, message?.model),
    time: entry.completedAt ?? entry.completed_at ?? entry.timestamp ?? entry.createdAt
      ?? entry.created_at ?? message?.createdAt,
    tokens: counts(input, output, cacheRead, cacheWrite, reasoning),
  };
}

function codeBuddy(entry) {
  const message = entry.message;
  const usage = message?.usage;
  if (!usage || (message.role ?? entry.role ?? entry.type) !== "assistant") return null;
  const read = tokenCount(usage.cache_read_input_tokens, usage.input_tokens_details?.cached_tokens) ?? 0;
  const write = tokenCount(usage.cache_creation_input_tokens)
    ?? ((tokenCount(usage.cache_creation?.ephemeral_5m_input_tokens) ?? 0)
      + (tokenCount(usage.cache_creation?.ephemeral_1h_input_tokens) ?? 0));
  const input = tokenCount(usage.input_tokens, usage.prompt_tokens) ?? 0;
  const output = tokenCount(usage.output_tokens, usage.completion_tokens);
  const reasoning = tokenCount(usage.output_tokens_details?.reasoning_tokens,
    usage.completion_tokens_details?.reasoning_tokens, usage.reasoning_tokens);
  return {
    id: identity(message.id, entry.providerData?.messageId, entry.id),
    model: modelName(message.model, entry.providerData?.requestModelId, entry.providerData?.model),
    time: entry.timestamp ?? message.timestamp ?? entry.createdAt,
    tokens: counts(usage.input_tokens_details?.cached_tokens != null || usage.prompt_tokens != null
      ? input : input + read + write, output, read, write, reasoning),
  };
}

function piFamily(entry) {
  const message = entry.message;
  const usage = message?.usage;
  if (entry.type !== "message" || message?.role !== "assistant" || !usage) return null;
  const inclusiveDetails = usage.input_tokens_details?.cached_tokens ?? usage.prompt_tokens_details?.cached_tokens;
  const read = tokenCount(usage.cacheRead, usage.cacheReadInputTokens, usage.cache_read,
    usage.cache_read_input_tokens, inclusiveDetails) ?? 0;
  const write = tokenCount(usage.cacheWrite, usage.cacheCreation, usage.cacheCreationInputTokens, usage.cache_creation,
    usage.cache_write, usage.cache_creation_input_tokens, usage.cache_write_input_tokens) ?? 0;
  const input = tokenCount(usage.input, usage.inputTokens, usage.input_tokens, usage.promptTokens, usage.prompt_tokens) ?? 0;
  const output = tokenCount(usage.output, usage.outputTokens, usage.output_tokens,
    usage.completionTokens, usage.completion_tokens);
  const reasoning = tokenCount(usage.reasoning, usage.reasoningTokens, usage.reasoning_tokens,
    usage.output_tokens_details?.reasoning_tokens, usage.completion_tokens_details?.reasoning_tokens);
  const inclusive = inclusiveDetails != null || usage.promptTokens != null || usage.prompt_tokens != null;
  return {
    id: identity(entry.id, message.id),
    parent: identity(entry.parentId),
    model: modelName(message.model, entry.model),
    time: entry.timestamp ?? message.timestamp,
    tokens: counts(inclusive ? input : input + read + write, output, read, write, reasoning),
  };
}

function fromEnvironment(value, homeDir) {
  if (typeof value !== "string" || !value.trim()) return null;
  const directory = value.trim();
  if (directory === "~") return homeDir;
  if (/^~[\\/]/.test(directory)) return join(homeDir, directory.slice(2));
  return isAbsolute(directory) ? normalize(directory) : null;
}

async function directoryEntries(directory, fail) {
  try {
    return await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code !== "ENOENT") fail();
    return [];
  }
}

async function subdirectories(directory, fail, select = () => true) {
  const entries = await directoryEntries(directory, fail);
  return entries
    .filter(entry => (entry.isDirectory() || entry.isSymbolicLink()) && select(entry.name))
    .map(entry => join(directory, entry.name));
}

async function piRoots(homeDir, fail) {
  const defaultAgent = join(homeDir, ".pi", "agent");
  const configuredAgent = fromEnvironment(process.env.PI_CODING_AGENT_DIR, homeDir);
  const configuredSessions = fromEnvironment(process.env.PI_CODING_AGENT_SESSION_DIR, homeDir);
  const roots = configuredSessions ? [configuredSessions] : [];
  for (const agent of new Set([defaultAgent, configuredAgent].filter(Boolean))) {
    // Other Pi-based tools can export the same override. Do not treat their data as Pi.
    if (agent.split(/[\\/]/).includes(".omp")) continue;
    roots.push(join(agent, "sessions"));
    try {
      const settings = JSON.parse(await readFile(join(agent, "settings.json"), "utf8"));
      const settingsDir = fromEnvironment(settings?.sessionDir, homeDir);
      if (settingsDir) roots.push(settingsDir);
    } catch (error) {
      if (error?.code !== "ENOENT") fail();
    }
  }
  return roots;
}

async function geminiRoots(homeDir, fail) {
  const profiles = await subdirectories(homeDir, fail, name => /^\.gemini-.+-home$/.test(name));
  const configuredHome = fromEnvironment(process.env.GEMINI_CLI_HOME, homeDir);
  const roots = [homeDir, configuredHome, ...profiles].filter(Boolean);
  const projects = [];
  for (const home of new Set(roots)) {
    projects.push(...await subdirectories(join(home, ".gemini", "tmp"), fail));
  }
  return projects.map(project => join(project, "chats"));
}

async function openClawRoots(homeDir, fail) {
  const rootNames = [".openclaw", ".clawdbot", ".moltbot", ".moldbot"];
  const profiles = await subdirectories(homeDir, fail, name => /^\.openclaw-.+/.test(name));
  const configured = fromEnvironment(process.env.OPENCLAW_STATE_DIR, homeDir);
  const roots = [...rootNames.map(name => join(homeDir, name)), ...profiles, configured].filter(Boolean);
  const agents = [];
  for (const root of new Set(roots)) {
    agents.push(...await subdirectories(join(root, "agents"), fail));
  }
  return agents.map(agent => join(agent, "sessions"));
}

async function* transcriptFiles(roots, matches, fail) {
  const visited = new Set();
  const pending = [...new Set(roots)].map(root => [root, true]);
  while (pending.length) {
    const [file, optional] = pending.pop();
    let info;
    try {
      info = await lstat(file);
    } catch (error) {
      if (!optional || error?.code !== "ENOENT") fail();
      continue;
    }

    try {
      if (info.isSymbolicLink()) info = await stat(file);
      if (!info.isDirectory() && (optional || !info.isFile() || !matches(file))) {
        if (optional) fail();
        continue;
      }
      const key = info.ino ? `${info.dev}:${info.ino}` : await realpath(file);
      if (visited.has(key)) continue;
      visited.add(key);
      if (info.isFile()) {
        yield { file, size: info.size };
        continue;
      }
      for (const entry of await readdir(file, { withFileTypes: true })) {
        if (entry.isDirectory() || entry.isSymbolicLink() || (entry.isFile() && matches(entry.name))) {
          pending.push([join(file, entry.name), false]);
        }
      }
    } catch {
      fail();
    }
  }
}

async function readLines(file, size, accept, fail) {
  if (size === 0) {
    if (file.toLowerCase().endsWith(".zst")) fail();
    return;
  }
  const stream = createReadStream(file, { end: size - 1 });
  const input = file.toLowerCase().endsWith(".zst") ? zlib.createZstdDecompress() : stream;
  const transfer = input === stream ? null : pipeline(stream, input).catch(() => fail());
  let partial = "";
  let discardLine = false;
  const acceptLine = line => {
    if (line.length > MAX_RECORD_LENGTH) {
      fail();
      return;
    }
    if (!line.trim()) return;
    let entry;
    try {
      entry = JSON.parse(line.trim());
    } catch {
      fail();
      return;
    }
    accept(entry);
  };
  try {
    for await (const chunk of input.setEncoding("utf8")) {
      const lines = (partial + chunk).split("\n");
      partial = lines.pop();
      if (discardLine && lines.length) {
        lines.shift();
        discardLine = false;
      }
      for (const line of lines) acceptLine(line);
      if (partial.length > MAX_RECORD_LENGTH) {
        discardLine = true;
        fail();
      }
      if (discardLine) partial = "";
    }
    if (!discardLine) acceptLine(partial);
  } finally {
    stream.destroy();
    input.destroy();
    await transfer;
  }
}

export async function readNativeJson({ homeDir = homedir(), now = Date.now(), emit }) {
  const configuredCodeBuddy = fromEnvironment(process.env.CODEBUDDY_CONFIG_DIR, homeDir);
  const configuredCola = fromEnvironment(process.env.COLA_DATA_DIR, homeDir);
  const sources = [
    ["Gemini CLI", gemini, fail => geminiRoots(homeDir, fail)],
    ["WorkBuddy", workBuddy, () => [".workbuddy-ai", ".workbuddy", "Workbuddy"]
      .map(name => join(homeDir, name, "projects"))],
    ["CodeBuddy", codeBuddy, () => [join(homeDir, ".codebuddy"), configuredCodeBuddy]
      .filter(Boolean).map(root => join(root, "projects"))],
    ["OpenClaw", piFamily, fail => openClawRoots(homeDir, fail)],
    ["pi", piFamily, fail => piRoots(homeDir, fail)],
    ["Cola", piFamily, () => [join(homeDir, ".cola"), configuredCola]
      .filter(Boolean).map(root => join(root, "sessions"))],
  ];
  let files = 0;
  const failedSources = [];
  for (const [source, parse, roots] of sources) {
    let failed = false;
    const fail = () => { failed = true; };
    const unique = new Map();
    const matches = file => JSONL_SUFFIX.test(file) || (parse === gemini && JSON_SUFFIX.test(file));
    for await (const { file, size } of transcriptFiles(await roots(fail), matches, fail)) {
      let session;
      const occurrences = new Map();
      const accept = entry => {
        if (!entry || typeof entry !== "object") return;
        if (entry.type === "session" || (parse === gemini && !entry.type && !entry.role)) {
          session ??= identity(entry.sessionId, entry.id);
        }
        const record = parse(entry);
        if (!record?.tokens) return;
        const startedAt = usageTime(record.time, now);
        if (!startedAt) return;
        const usage = { source, model: record.model, startedAt, ...record.tokens };
        const total = usage.inputTokens + usage.outputTokens;
        let key;
        if (record.id !== undefined) {
          // Pi-based forks can copy a prefix under a different session header.
          const fields = parse === piFamily ? [record.id, record.parent, startedAt] : [record.id];
          key = JSON.stringify(fields);
        } else {
          // IDs are optional in older logs. Retain separate calls with different usage.
          const sessionKey = identity(entry.sessionId, entry.session_id, session)
            ?? basename(file).replace(/\.(?:jsonl?|jsonl\.zst)$/i, "");
          const fingerprint = JSON.stringify([sessionKey, startedAt, usage.model, ...Object.values(record.tokens)]);
          const occurrence = (occurrences.get(fingerprint) ?? 0) + 1;
          occurrences.set(fingerprint, occurrence);
          key = JSON.stringify(["anonymous", fingerprint, occurrence]);
        }
        const current = unique.get(key);
        if (!current || total > current.inputTokens + current.outputTokens
          || (total === current.inputTokens + current.outputTokens
            && current.model === "unknown" && usage.model !== "unknown")) {
          unique.set(key, usage);
        }
      };
      files += 1;
      try {
        if (JSON_SUFFIX.test(file)) {
          const data = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, ""));
          const messages = data?.messages ?? data?.history;
          if (!Array.isArray(messages)) fail();
          else {
            session = identity(data.sessionId, data.id);
            for (const entry of messages) accept(entry);
          }
        } else {
          await readLines(file, size, accept, fail);
        }
      } catch {
        fail();
      }
    }
    if (failed) failedSources.push(source);
    for (const usage of unique.values()) emit(usage);
  }
  return { files, failedSources };
}
