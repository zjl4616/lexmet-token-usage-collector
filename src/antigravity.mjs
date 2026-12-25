// The on-disk field layout is documented by ccusage (MIT, copyright 2025 ryoppippi).
// https://github.com/ccusage/ccusage/tree/main/rust/adapters/antigravity/src/parser
import {
  accessSync, chmodSync, constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { lstat, readdir, realpath, stat } from "node:fs/promises";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { devNull, tmpdir } from "node:os";
import path from "node:path";

export const ANTIGRAVITY_SOURCE = "Antigravity";
export const ANTIGRAVITY_RETENTION_DAYS = 31;
const MAX_METADATA_BYTES = 64 * 1024 * 1024;
const MAX_SQLITE_CLI_METADATA_BYTES = 32 * 1024 * 1024;
const MAX_TOKEN_COUNT = 1_000_000_000_000;
const GOOGLE_PROVIDERS = new Set([3, 24, 30]);
const LEGACY_MODELS = new Map([
  [246, "gemini-2.5-pro"],
  [312, "gemini-2.5-flash"],
  [313, "gemini-2.5-flash-thinking"],
  [329, "gemini-2.5-flash-thinking"],
  [330, "gemini-2.5-flash-lite"],
  [281, "claude-sonnet-4"],
  [282, "claude-sonnet-4"],
  [290, "claude-opus-4"],
  [291, "claude-opus-4"],
  [333, "claude-4.5-sonnet"],
  [334, "claude-4.5-sonnet"],
  [340, "claude-4.5-haiku"],
  [341, "claude-4.5-haiku"],
  [342, "gpt-oss-120b-medium"],
]);

function readVarint(bytes, cursor) {
  let result = 0n;
  for (let shift = 0n; shift <= 63n; shift += 7n) {
    const byte = bytes[cursor.offset++];
    if (byte === undefined || (shift === 63n && byte > 1)) {
      throw new Error("Invalid Antigravity protobuf varint");
    }
    result |= BigInt(byte & 127) << shift;
    if ((byte & 128) === 0) return result;
  }
  throw new Error("Invalid Antigravity protobuf varint");
}

function fields(bytes, wanted) {
  const result = new Map();
  if (!bytes) return result;
  const cursor = { offset: 0 };
  while (cursor.offset < bytes.length) {
    const tag = readVarint(bytes, cursor);
    const number = Number(tag >> 3n);
    const wire = Number(tag & 7n);
    if (number === 0 || number > 0x1fffffff) {
      throw new Error("Invalid Antigravity protobuf tag");
    }
    let value;
    if (wire === 0) {
      value = readVarint(bytes, cursor);
    } else {
      const length = wire === 2 ? Number(readVarint(bytes, cursor)) : { 1: 8, 5: 4 }[wire];
      if (!Number.isSafeInteger(length) || length > bytes.length - cursor.offset) {
        throw new Error("Invalid Antigravity protobuf field length");
      }
      const end = cursor.offset + length;
      if (wire === 2 && wanted.includes(number)) value = bytes.subarray(cursor.offset, end);
      cursor.offset = end;
    }
    if (value === undefined || !wanted.includes(number)) continue;
    if (!result.has(number)) result.set(number, []);
    result.get(number).push(value);
  }
  return result;
}

function firstBytes(values, number) {
  return values.get(number)?.find(Buffer.isBuffer);
}

function uint(values, number) {
  const value = values.get(number)?.findLast((item) => typeof item === "bigint");
  if (value === undefined) return 0;
  const count = Number(value);
  if (!Number.isSafeInteger(count)) throw new Error("Antigravity protobuf value is out of range");
  return count;
}

function readText(values, number, limit) {
  const encoded = firstBytes(values, number);
  if (!encoded?.length || encoded.length > limit) return null;
  return encoded.toString("utf8").trim();
}

function modelName(values, ...keys) {
  for (const key of keys) {
    const raw = readText(values, key, 96);
    const name = raw?.toLowerCase()
      .replace(/^models\//, "")
      .replace(/ \((high|medium|low|minimal|thinking|orchestrator)\)$/, "-$1")
      .replaceAll(" ", "-");
    if (name && /^(?:gemini-(?:\d|pro|flash|default)[a-z0-9.-]*|(?:claude|gpt)-[a-z0-9][a-z0-9.-]*)$/.test(name)) {
      return name;
    }
  }
  return null;
}

function personalModelName(values, ...keys) {
  for (const key of keys) {
    const raw = readText(values, key, 96);
    const model = raw?.toLowerCase().replace(/^models\//, "")
      .replace(/ \(([a-z0-9-]+)\)$/, "-$1").replaceAll(" ", "-");
    if (model && /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)?$/.test(model)) return model;
  }
  return null;
}

function timestamp(blob) {
  const values = fields(blob, [1, 2]);
  const seconds = uint(values, 1);
  const nanos = uint(values, 2);
  if (seconds <= 0 || nanos >= 1e9) return null;
  const millis = new Date(seconds * 1000 + Math.floor(nanos / 1e6));
  return Number.isNaN(millis.getTime()) ? null : millis.toISOString();
}

function stepIndexes(values) {
  const indexes = [];
  for (const value of values.get(2) || []) {
    if (typeof value === "bigint") {
      indexes.push(Number(value));
    } else {
      const cursor = { offset: 0 };
      while (cursor.offset < value.length) indexes.push(Number(readVarint(value, cursor)));
    }
  }
  return [...new Set(indexes.filter(Number.isSafeInteger))];
}

function parseUsage(blob, personal = false) {
  if (!blob) return null;
  const values = fields(blob, [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]);
  const cacheWriteTokens = uint(values, 4);
  const cacheReadTokens = uint(values, 5);
  const inputTokens = uint(values, 2) + cacheReadTokens + cacheWriteTokens;
  const recordedOutput = uint(values, 3);
  const visibleOutput = uint(values, 10);
  const recordedReasoning = uint(values, 9);
  const reasoningTokens = personal && values.has(10)
    ? Math.max(recordedReasoning, recordedOutput - visibleOutput)
    : recordedReasoning;
  const outputTokens = Math.max(recordedOutput, visibleOutput + reasoningTokens);
  const totalTokens = inputTokens + outputTokens;
  if (totalTokens === 0) return null;
  if (!Number.isSafeInteger(totalTokens) || totalTokens > MAX_TOKEN_COUNT) {
    throw new Error("Antigravity token count is out of range");
  }
  const ids = new Map();
  for (const [kind, number] of [["response", 11], ["provider", 12], ["message", 7]]) {
    const id = readText(values, number, 512);
    if (id && /^[!-~]+$/.test(id)) ids.set(kind, id);
  }
  return {
    ids,
    modelId: uint(values, 1),
    providerCode: uint(values, 6),
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens,
    totalTokens,
  };
}

function sameCounters(left, right) {
  return left.inputTokens === right.inputTokens && left.outputTokens === right.outputTokens &&
    left.cacheReadTokens === right.cacheReadTokens && left.cacheWriteTokens === right.cacheWriteTokens &&
    left.reasoningTokens === right.reasoningTokens &&
    (!left.modelId || !right.modelId || left.modelId === right.modelId);
}

function parseAttempts(values, primaryField, retryField, personal) {
  const primary = parseUsage(firstBytes(values, primaryField), personal);
  const attempts = [{ usage: primary, ordinal: 0 }];
  let mirrorFound = false;
  for (const [index, retry] of (values.get(retryField) || []).entries()) {
    if (!Buffer.isBuffer(retry)) continue;
    const retryFields = fields(retry, [2]);
    const usage = parseUsage(firstBytes(retryFields, 2), personal);
    if (!usage) continue;
    if (!mirrorFound && primary && sameCounters(primary, usage) &&
      [...usage.ids].every(([kind, id]) => primary.ids.get(kind) === id)) {
      // Retry metadata can repeat the main attempt once.
      mirrorFound = true;
      continue;
    }
    attempts.push({ usage, ordinal: index + 1 });
  }
  return attempts.filter((attempt) => attempt.usage);
}

function parseGeneration(idx, blob, personal) {
  const root = fields(blob, [1, 2]);
  const chatModel = firstBytes(root, 1);
  if (!chatModel) throw new Error("Antigravity generation metadata is missing a model record");
  const values = fields(chatModel, [3, 4, 9, 17, 19, 21]);
  const timing = fields(firstBytes(values, 9), [4]);
  return {
    idx,
    model: (personal ? personalModelName : modelName)(values, 19, 21),
    modelId: uint(values, 3),
    timestamp: timestamp(firstBytes(timing, 4)),
    linkedSteps: stepIndexes(root),
    attempts: parseAttempts(values, 4, 17, personal),
  };
}

function parseStep(idx, blob, personal) {
  const values = fields(blob, [1, 8, 9, 24, 28]);
  const attempts = parseAttempts(values, 9, 28, personal);
  const model = fields(firstBytes(values, 24), [1, 7, 8, 12]);
  return {
    idx,
    model: (personal ? personalModelName : modelName)(model, 12, 8),
    modelId: uint(model, 1),
    providerCode: uint(model, 7),
    timestamp: timestamp(firstBytes(values, 1)) || timestamp(firstBytes(values, 8)),
    attempts,
  };
}

function providerName(model, providerCode) {
  if (model?.startsWith("gemini-")) return "Google";
  if (model?.startsWith("claude-")) return "Anthropic";
  if (model?.startsWith("gpt-")) return "OpenAI";
  return GOOGLE_PROVIDERS.has(providerCode) ? "Google" : null;
}

function indexedValue(index, key, value) {
  if (!index.has(key)) index.set(key, new Set());
  index.get(key).add(value);
}

function idKey(kind, id) {
  return `${kind}:${id}`;
}

function identities(ids) {
  return [...ids].map(([kind, id]) => idKey(kind, id));
}

function matchingIds(left, right) {
  // Local messages may contain several provider attempts. Distinct provider IDs keep them apart.
  for (const kind of ["response", "provider"]) {
    if (left.has(kind) && right.has(kind)) return left.get(kind) === right.get(kind);
  }
  return Boolean(left.get("message")) && left.get("message") === right.get("message");
}

function matchingAttempt(left, right, linked) {
  if (!matchingIds(left.ids, right.ids)) return false;
  return ["response", "provider"].some((kind) => left.ids.has(kind) && right.ids.has(kind)) ||
    (linked && sameCounters(left, right));
}

function conflictingProviderIds(left, right) {
  for (const kind of ["response", "provider"]) {
    if (left.has(kind) && right.has(kind)) return left.get(kind) !== right.get(kind);
  }
  return false;
}

function isIndexMirror(left, right) {
  const conflicting = [...left.ids].some(([kind, id]) => right.ids.has(kind) && right.ids.get(kind) !== id);
  return !conflicting && sameCounters(left, right);
}

function makeCall({ row, usage, models, startedAt, timestampRank, ids, location, generation, relatedModel,
  personal, ordinal }) {
  const modelId = usage.modelId || row.modelId;
  const explicitModel = !modelId || !row.modelId || modelId === row.modelId ? row.model : null;
  const namedModel = explicitModel || relatedModel || models.get(modelId) || LEGACY_MODELS.get(modelId);
  const provider = providerName(namedModel, usage.providerCode || row.providerCode);
  const model = namedModel || (modelId && (provider || personal) ? `antigravity-model-${modelId}` : null);
  return {
    ids,
    location,
    generation,
    timestampRank,
    modelRank: explicitModel ? 3 : namedModel ? 2 : model ? 1 : 0,
    model,
    provider,
    startedAt,
    ...(personal ? { modelId, ordinal } : {}),
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    reasoningTokens: usage.reasoningTokens,
    totalTokens: usage.totalTokens,
  };
}

function earliestTimestamp(timestamps) {
  return timestamps.filter(Boolean).sort()[0] || null;
}

function callsFromRows(generations, steps, conversationKey, personal = false) {
  const stepCalls = new Map();
  const stepIds = new Map();
  const stepTimes = new Map();
  const models = new Map();
  for (const row of [...generations, ...steps]) {
    if (row.model && row.modelId && !models.has(row.modelId)) models.set(row.modelId, row.model);
  }
  for (const row of steps) {
    if (row.timestamp) stepTimes.set(row.idx, row.timestamp);
    for (const attempt of row.attempts) {
      const record = { row, ...attempt };
      indexedValue(stepCalls, row.idx, record);
      for (const id of identities(attempt.usage.ids)) indexedValue(stepIds, id, record);
    }
  }
  const matchedSteps = new Set();
  const calls = [];
  for (const row of generations) {
    // In the CLI layout with no explicit link, the metadata and step share an index.
    const linkedSteps = personal && !row.linkedSteps.length ? [row.idx] : row.linkedSteps;
    const linked = linkedSteps.flatMap((index) => [...(stepCalls.get(index) || [])]);
    const linkedTime = earliestTimestamp(linkedSteps.map((idx) => stepTimes.get(idx)));
    for (const { usage, ordinal } of row.attempts) {
      const related = new Set(
        identities(usage.ids).flatMap((id) => [...(stepIds.get(id) || [])])
          .filter((step) => matchingAttempt(usage, step.usage, linkedSteps.includes(step.row.idx))),
      );
      for (const step of linked) {
        if (step.ordinal === ordinal && isIndexMirror(usage, step.usage)) related.add(step);
      }
      const ids = new Map(usage.ids);
      const matched = [];
      for (const step of related) {
        if (conflictingProviderIds(ids, step.usage.ids)) continue;
        matched.push(step);
        matchedSteps.add(step);
        for (const [kind, id] of step.usage.ids) if (!ids.has(kind)) ids.set(kind, id);
      }
      const matchTime = earliestTimestamp(matched.map(({ row: step }) => step.timestamp));
      const startedAt = row.timestamp || matchTime || linkedTime;
      const location = ordinal === 0 && linkedSteps.length
        ? `step:${conversationKey}:${linkedSteps.reduce((min, idx) => Math.min(min, idx))}:0`
        : `generation:${conversationKey}:${row.idx}:${ordinal}`;
      const relatedModel = matched.find(({ row: step }) => step.model &&
        (personal ? !usage.modelId || !step.modelId || step.modelId === usage.modelId :
          step.modelId && step.modelId === usage.modelId))?.row.model;
      const measuredUsage = personal ? matched.reduce((best, step) =>
        step.usage.totalTokens > best.totalTokens ? step.usage : best, usage) : usage;
      calls.push(makeCall({
        row, usage: measuredUsage, models, startedAt, ids, location, generation: true, relatedModel, personal, ordinal,
        timestampRank: row.timestamp ? 3 : matchTime ? 2 : linkedTime ? 1 : 0,
      }));
    }
  }
  for (const attempts of stepCalls.values()) {
    for (const step of attempts) {
      if (matchedSteps.has(step)) continue;
      const { row, usage, ordinal } = step;
      calls.push(makeCall({
        row, usage, models, startedAt: row.timestamp, ids: usage.ids, personal, ordinal,
        location: `step:${conversationKey}:${row.idx}:${ordinal}`,
        generation: false, timestampRank: row.timestamp ? 2 : 0,
      }));
    }
  }
  return calls;
}

function compareCalls(left, right) {
  return right.ids.size - left.ids.size || Number(right.generation) - Number(left.generation) ||
    right.timestampRank - left.timestampRank || right.modelRank - left.modelRank ||
    right.totalTokens - left.totalTokens || left.location.localeCompare(right.location) ||
    (left.file?.localeCompare(right.file) ?? 0);
}

function canMergeCall(group, call, personal) {
  if (group.model.provider && call.provider && group.model.provider !== call.provider) return false;
  if (group.ids.has("response") && call.ids.has("response")) {
    return group.ids.get("response") === call.ids.get("response");
  }
  if (group.ids.has("provider") && call.ids.has("provider")) {
    return group.ids.get("provider") === call.ids.get("provider");
  }
  if (personal && !group.files.has(call.file) && group.counts.ordinal === call.ordinal &&
      call.startedAt && group.time.startedAt === call.startedAt &&
      matchingIds(group.ids, call.ids) && sameCounters(group.counts, call)) return true;
  return group.locations.has(call.location) && sameCounters(group.counts, call) &&
    (group.ids.size === 0 || call.ids.size === 0 || matchingIds(group.ids, call.ids));
}

function groupCalls(calls, personal = false) {
  const index = new Map();
  const groups = [];
  for (const call of calls.sort(compareCalls)) {
    const keys = [...identities(call.ids), call.location];
    const candidates = new Set(keys.flatMap((key) => [...(index.get(key) || [])]));
    let group = [...candidates].find((candidate) => canMergeCall(candidate, call, personal));
    if (!group) {
      group = { ids: new Map(), locations: new Set(), counts: call, time: call, model: call };
      if (personal) group.files = new Set();
      groups.push(group);
    }
    if (personal) group.files.add(call.file);
    for (const [kind, id] of call.ids) if (!group.ids.has(kind)) group.ids.set(kind, id);
    group.locations.add(call.location);
    for (const key of keys) indexedValue(index, key, group);
    const current = group.counts;
    const betterCounts = personal ? call.totalTokens > current.totalTokens :
      (call.generation && !current.generation) ||
      (call.generation === current.generation && call.totalTokens > current.totalTokens);
    if (betterCounts) {
      group.counts = call;
    }
    const timing = group.time;
    if (call.timestampRank > timing.timestampRank ||
      (call.timestampRank === timing.timestampRank && call.startedAt < timing.startedAt)) {
      group.time = call;
    }
    const modelAttribute = personal ? "model" : "provider";
    if (call[modelAttribute] && (!group.model[modelAttribute] || call.modelRank > group.model.modelRank)) {
      group.model = call;
    }
  }
  return groups;
}

function usageStartTime(since, endTime) {
  if (since === undefined) return endTime - ANTIGRAVITY_RETENTION_DAYS * 86_400_000;
  const match = typeof since === "string" &&
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.exec(since);
  const time = match ? Date.parse(since) : NaN;
  // Date.parse can normalize invalid calendar dates.
  if (!Number.isFinite(time) || new Date(match[1] + "Z").toISOString().slice(0, 19) !== match[1]) {
    throw new RangeError("Antigravity since must be a valid ISO timestamp with a time zone");
  }
  return time;
}

function deduplicateCalls(calls, startTime, endTime) {
  const events = [];
  let unattributedCalls = 0;
  let excludedCalls = 0;
  for (const group of groupCalls(calls)) {
    const startedAt = group.time.startedAt;
    const time = Date.parse(startedAt);
    if (Number.isFinite(time) && time < startTime) continue;
    const { model, provider } = group.model;
    if (provider === "Anthropic" || provider === "OpenAI") {
      excludedCalls += 1;
      continue;
    }
    const responseId = group.ids.get("response");
    if (!startedAt || !model?.startsWith("gemini-") || provider !== "Google" ||
      !responseId || time > endTime) {
      unattributedCalls += 1;
      continue;
    }
    // Provisional message and local IDs can change once a response is stored.
    const digest = createHash("sha256").update(`antigravity\nresponse:${responseId}`).digest("hex");
    const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens, totalTokens } = group.counts;
    events.push({
      eventId: `agy-${digest}`,
      source: ANTIGRAVITY_SOURCE,
      provider,
      model,
      startedAt,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      reasoningTokens,
      totalTokens,
    });
  }
  events.sort((left, right) => left.startedAt.localeCompare(right.startedAt) || left.eventId.localeCompare(right.eventId));
  return { events, unattributedCalls, excludedCalls };
}

function* executableCandidates(name, directories) {
  const paths = new Set(directories.filter(Boolean).map((directory) => path.resolve(directory, name)));
  for (const candidate of paths) {
    try {
      accessSync(candidate, constants.X_OK);
      yield candidate;
    } catch {
      // Try the next standard installation location or PATH entry.
    }
  }
}

function cliName(name) {
  return process.platform === "win32" ? `${name}.exe` : name;
}

function cliCandidates(name, directories = []) {
  return executableCandidates(cliName(name), [
    ...directories,
    ...(process.env.PATH || "").split(path.delimiter),
  ]);
}

async function sqliteRuntime({ sqliteOnly = false, nativeOnly = false } = {}) {
  if (!sqliteOnly) {
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const database = new DatabaseSync(":memory:");
      try {
        const [row] = database.prepare("SELECT 1 AS ok").iterate();
        if (row?.ok === 1) {
          return { mode: "node:sqlite", DatabaseSync };
        }
      } finally {
        database.close();
      }
    } catch {
      // An installed SQLite CLI can provide the same projection.
    }
  }
  if (!nativeOnly) {
    const configured = process.env.TOKEN_USAGE_SQLITE_PATH;
    const preferred = configured && path.isAbsolute(configured) &&
      path.basename(configured).toLowerCase() === cliName("sqlite3")
      ? path.dirname(configured)
      : null;
    for (const sqlite of cliCandidates("sqlite3", [preferred, path.dirname(process.execPath)])) {
      const probe = spawnSync(sqlite, ["-init", devNull, "-batch", "-readonly", ":memory:", "SELECT 1;"], {
        encoding: "utf8", timeout: 2000, windowsHide: true,
      });
      if (probe.status === 0 && probe.stdout?.trim() === "1") return { mode: "sqlite3", sqlite };
    }
  }
  return { mode: null };
}

export async function antigravitySqliteRuntime(options) {
  const runtime = await sqliteRuntime(options);
  return { mode: runtime.mode, executable: runtime.sqlite ?? null };
}

function usageQuery(withGeneration, withSteps, text = false) {
  const maxBytes = text ? MAX_SQLITE_CLI_METADATA_BYTES : MAX_METADATA_BYTES;
  const project = (column) => {
    const projection = text ? `hex(${column})` : column;
    return `CASE WHEN typeof(${column})='blob' AND length(${column})=0 THEN '-'` +
      ` WHEN typeof(${column})='blob' AND length(${column})<=${maxBytes} THEN ${projection} END`;
  };
  const index = "CASE WHEN typeof(idx)='integer' THEN idx END AS idx";
  const generation = `SELECT 0 AS kind, ${index}, ${project("data")} AS blob FROM gen_metadata`;
  const steps = `SELECT 1 AS kind, ${index}, ${project("metadata")} AS blob FROM steps WHERE metadata IS NOT NULL`;
  return `${[withGeneration && generation, withSteps && steps].filter(Boolean).join(" UNION ALL ")} ORDER BY kind, idx;`;
}

const USAGE_TABLE_QUERY = "SELECT lower(name) AS name FROM sqlite_master " +
  "WHERE type='table' AND name COLLATE NOCASE IN ('gen_metadata','steps');";
const SQLITE_READ_PRAGMAS = "PRAGMA query_only=ON; PRAGMA trusted_schema=OFF;";

function queryNative(runtime, filePath, visit) {
  const database = new runtime.DatabaseSync(filePath, { readOnly: true });
  try {
    database.exec(`${SQLITE_READ_PRAGMAS} PRAGMA busy_timeout=1500; BEGIN;`);
    const tables = new Set(database.prepare(USAGE_TABLE_QUERY).all().map(({ name }) => name));
    if (!tables.size) return false;
    const query = usageQuery(tables.has("gen_metadata"), tables.has("steps"));
    for (const row of database.prepare(query).iterate()) visit(row);
    return true;
  } finally {
    database.close();
  }
}

function sqliteCliQuery(runtime, filePath, query) {
  const result = spawnSync(runtime.sqlite, [
    "-init", devNull, "-batch", "-bail", "-readonly", "-noheader", "-separator", "\t",
    filePath, `${SQLITE_READ_PRAGMAS} ${query}`,
  ], { encoding: "utf8", timeout: 8000, maxBuffer: 128 * 1024 * 1024, windowsHide: true });
  if (result.status !== 0) throw new Error("Antigravity SQLite metadata query failed");
  return result.stdout;
}

function queryCli(runtime, filePath, visit) {
  const tables = new Set(sqliteCliQuery(runtime, filePath, USAGE_TABLE_QUERY).trim().split(/\r?\n/));
  const hasGeneration = tables.has("gen_metadata");
  const hasSteps = tables.has("steps");
  if (!hasGeneration && !hasSteps) return false;
  const query = usageQuery(hasGeneration, hasSteps, true);
  for (const line of sqliteCliQuery(runtime, filePath, query).split(/\r?\n/)) {
    if (!line) continue;
    const [kind, idx, blob] = line.split("\t");
    visit({ kind: Number(kind), idx: /^-?\d+$/.test(idx) ? Number(idx) : NaN, blob });
  }
  return true;
}

const PROFILE_ID = /^[a-f0-9]{64}$/;
const SQLITE_FILE = /\.(?:db|sqlite3?)$/i;
const LEGACY_CONVERSATION_FILE = /\.(?:pb|jsonl?)(?:\.gz)?$/i;
const SQLITE_WAL_FILE = /\.(?:db|sqlite3?)-wal$/i;

function t3AntigravityBase(homeDir) {
  return path.join(homeDir, ".t3", "userdata", "providers", "antigravity");
}

function t3AntigravityDirectory(homeDir, profileId) {
  if (!PROFILE_ID.test(profileId || "")) throw new Error("T3 Antigravity 实例标识无效");
  return path.join(t3AntigravityBase(homeDir), profileId);
}

function emptyConversations(errors = 0) {
  return { found: false, files: [], unsupported: [], errors };
}

function isWithinDirectory(directory, base) {
  const relative = path.relative(base, directory);
  return relative !== "" && relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function isSameOrWithinDirectory(directory, base) {
  return directory === base || isWithinDirectory(directory, base);
}

function overlapsAnyDirectory(target, bases) {
  return bases.some(
    (base) =>
      Boolean(base) &&
      (isSameOrWithinDirectory(target, base) || isWithinDirectory(base, target)),
  );
}

async function existingRealpath(target) {
  try {
    return await realpath(target);
  } catch {
    return null;
  }
}

function standardStoragePaths(homeDir) {
  const gemini = path.join(homeDir, ".gemini");
  // These active storage layouts are documented by https://ccusage.com/guide/antigravity/.
  return [
    ["desktop", gemini, "antigravity"],
    ["desktop", gemini, "antigravity-ide"],
    ["desktop", path.join(homeDir, ".config"), "antigravity"],
    ["cli", gemini, "antigravity-cli"],
    ["cli", gemini, "antigravity-acp"],
  ];
}

async function t3ProfileIds(homeDir) {
  try {
    const entries = await readdir(t3AntigravityBase(homeDir), { withFileTypes: true });
    return entries.filter((entry) => PROFILE_ID.test(entry.name)).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
}

async function forbiddenRelocationBases(homeDir, { excludeProfileId = null, excludeStandard = false } = {}) {
  const candidates = [t3AntigravityBase(homeDir)];
  const backupPath = path.join(homeDir, ".gemini", "antigravity-backup");
  if (excludeStandard) {
    candidates.push(backupPath);
  } else {
    candidates.push(
      path.join(homeDir, ".gemini"),
      path.join(homeDir, ".config", "antigravity"),
      backupPath,
      ...standardStoragePaths(homeDir).map(([, base, storage]) => path.join(base, storage)),
    );
  }
  for (const id of await t3ProfileIds(homeDir)) {
    if (excludeProfileId && id === excludeProfileId) continue;
    candidates.push(path.join(t3AntigravityBase(homeDir), id, "antigravity-acp"));
  }
  const resolved = await Promise.all(candidates.map(existingRealpath));
  return [...new Set(resolved.filter(Boolean))];
}

async function inspectConversations(
  base,
  storage,
  { allowRelocatedStorage = false, getForbiddenBases = null } = {},
) {
  const inventory = emptyConversations();
  let root;
  let rootExists = false;
  try {
    const realBase = await realpath(base);
    const storagePath = path.join(realBase, storage);
    let realStorage;
    try {
      const storageStat = await lstat(storagePath);
      rootExists = true;
      if (storageStat.isSymbolicLink()) {
        if (!allowRelocatedStorage) return emptyConversations(1);
        realStorage = await realpath(storagePath);
        if (!(await lstat(realStorage)).isDirectory() || path.dirname(realStorage) === realStorage) {
          return emptyConversations(1);
        }
        if (isSameOrWithinDirectory(realBase, realStorage)) return emptyConversations(1);
        if (!isWithinDirectory(realStorage, realBase)) {
          const forbiddenBases = getForbiddenBases ? await getForbiddenBases() : [];
          if (overlapsAnyDirectory(realStorage, forbiddenBases)) return emptyConversations(1);
        }
      } else if (storageStat.isDirectory()) {
        realStorage = await realpath(storagePath);
        if (!isWithinDirectory(realStorage, realBase)) return emptyConversations(1);
      } else {
        return emptyConversations(1);
      }
    } catch (error) {
      return emptyConversations(Number(rootExists || error.code !== "ENOENT"));
    }

    rootExists = false;
    const designated = path.join(realStorage, "conversations");
    try {
      const designatedStat = await lstat(designated);
      rootExists = true;
      if (designatedStat.isSymbolicLink() || !designatedStat.isDirectory()) return emptyConversations(1);
      root = await realpath(designated);
      if (!isWithinDirectory(root, realStorage)) return emptyConversations(1);
    } catch (error) {
      return emptyConversations(Number(rootExists || error.code !== "ENOENT"));
    }
  } catch (error) {
    return emptyConversations(Number(error.code !== "ENOENT"));
  }
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
      inventory.found = true;
    } catch {
      inventory.errors += 1;
      continue;
    }
    const databaseNames = new Set(entries
      .filter((entry) => entry.isFile() && SQLITE_FILE.test(entry.name))
      .map((entry) => entry.name));
    for (const entry of entries) {
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(filePath);
      } else if (entry.isSymbolicLink()) {
        // A linked subtree or file can cross into another account's storage.
        inventory.errors += 1;
      } else if (entry.isFile()) {
        if (databaseNames.has(entry.name)) inventory.files.push(filePath);
        else if (LEGACY_CONVERSATION_FILE.test(entry.name)) inventory.unsupported.push(filePath);
        else if (SQLITE_WAL_FILE.test(entry.name) &&
          !databaseNames.has(entry.name.replace(/-wal$/i, ""))) inventory.unsupported.push(filePath);
      }
    }
  }
  return inventory;
}

function hasConversations({ files, unsupported }) {
  return files.length > 0 || unsupported.length > 0;
}

async function inspectT3Profile(homeDir, profileId) {
  const directory = t3AntigravityDirectory(homeDir, profileId);
  try {
    if (!(await lstat(directory)).isDirectory()) return emptyConversations(1);
  } catch (error) {
    return emptyConversations(Number(error.code !== "ENOENT"));
  }
  return inspectConversations(directory, "antigravity-acp", {
    allowRelocatedStorage: true,
    getForbiddenBases: () => forbiddenRelocationBases(homeDir, { excludeProfileId: profileId }),
  });
}

async function discoverT3Profiles(homeDir) {
  let entries;
  try {
    entries = await readdir(t3AntigravityBase(homeDir), { withFileTypes: true });
  } catch (error) {
    return { profiles: [], errors: Number(error.code !== "ENOENT") };
  }
  const profileIds = entries.filter((entry) => PROFILE_ID.test(entry.name)).map((entry) => entry.name).sort();
  const profiles = [];
  let errors = 0;
  for (const id of profileIds) {
    const inventory = await inspectT3Profile(homeDir, id);
    errors += inventory.errors;
    if (hasConversations(inventory)) profiles.push({ id, inventory });
  }
  return { profiles, errors };
}

export async function listAntigravityT3Profiles(homeDir) {
  const { profiles } = await discoverT3Profiles(homeDir);
  return profiles.map(({ id }) => id);
}

// Only inspect the selected source following explicit family-account consent.
// Only export comparisons. All active sources in a combined scan must agree.
// A system-keyring login without a selected file is not evidence of a match.
async function selectedLoginEmail(homeDir, selected, scope) {
  try {
    let profileId = selected;
    const sources = [];
    if (!profileId && scope !== "default") {
      const selection = await antigravitySourceSelection(homeDir);
      if (selection?.required) return null;
      if (!selection?.hasDefault && selection?.profiles?.length === 1) profileId = selection.profiles[0];
    }
    if (profileId) {
      sources.push(t3QuotaSource(t3AntigravityDirectory(homeDir, profileId)));
    } else {
      const active = [];
      for (const [, base, storage] of standardStoragePaths(homeDir)) {
        const directory = path.join(base, storage);
        if (lstatSync(path.join(directory, "conversations"), { throwIfNoEntry: false })) active.push(directory);
      }
      if (!active.length || lstatSync(path.join(homeDir, ".gemini", "antigravity-unified-session"),
          { throwIfNoEntry: false })) return null;
      const name = "antigravity-oauth-token";
      for (const directory of active) {
        if (await realpath(directory) !== path.join(await realpath(homeDir), path.relative(homeDir, directory))) return null;
        if ([name + "-unified", name + "-unified-session"].some((file) =>
          lstatSync(path.join(directory, file), { throwIfNoEntry: false }))) return null;
        sources.push({ directory, name });
      }
    }
    const emails = new Set();
    for (const source of sources) {
      if (!source) return null;
      const file = path.join(source.directory, source.name);
      const stat = await lstat(file);
      if (!stat.isFile() || stat.size > 65536) return null;
      const email = JSON.parse(readFileSync(file, "utf8")).id_token_email;
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) return null;
      emails.add(email.trim().toLowerCase());
    }
    return emails.size === 1 ? emails.values().next().value : null;
  } catch {
    return null;
  }
}

export async function compareFamilyLogin(homeDir, selected, scope, binding) {
  const email = await selectedLoginEmail(homeDir, selected, scope);
  if (!email) return "unavailable";
  const value = createHash("sha256").update(binding.bindingId + "\n" + email).digest("hex");
  return value === binding.expectedDigest ? "matched" : "mismatch";
}

// The enrollment ID is rotated on revocation and the salt is device-specific.
// An address outside this family never leaves the device, even as a digest.
export async function matchFamilyRoster(homeDir, selected, scope, offer) {
  if (typeof offer?.id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(offer.id) ||
      typeof offer.salt !== "string" || !/^[a-f0-9]{64}$/.test(offer.salt) ||
      !Array.isArray(offer.choices) || !offer.choices.length || offer.choices.length > 6 ||
      new Set(offer.choices).size !== offer.choices.length ||
      !offer.choices.every((item) => typeof item === "string" && /^[a-f0-9]{64}$/.test(item))) return null;
  const email = await selectedLoginEmail(homeDir, selected, scope);
  if (!email) return { state: "unavailable" };
  const digest = (kind) => createHash("sha256").update(kind + "\n" + offer.salt + "\n" + email).digest("hex");
  if (!offer.choices.includes(digest("candidate"))) return { state: "outside" };
  return { state: "matched", reply: { id: offer.id, proof: digest("confirm") } };
}

function matchesLogin(bytes, digest) {
  const email = JSON.parse(bytes.toString("utf8")).id_token_email;
  return typeof email === "string" && email.trim().length > 0 &&
    createHash("sha256").update(email.trim().toLowerCase()).digest("hex") === digest;
}

// Opt-in Linux mode. Do not fall back to desktop, another profile, or an
// unverified CLI session when the selected logins no longer agree.
export async function verifyCombinedLogin(homeDir, profileId, digest) {
  const rejected = new Error("Antigravity account or source verification failed. Upload blocked.");
  try {
    if (!PROFILE_ID.test(digest || "")) throw rejected;
    const profile = path.join(t3AntigravityDirectory(homeDir, profileId), "antigravity-acp");
    const cli = path.join(homeDir, ".gemini", "antigravity-cli");
    const marker = path.join(homeDir, ".gemini", "antigravity-unified-session");
    const token = path.join(profile, "antigravity-oauth-token");
    if (await realpath(profile) !== profile || await realpath(cli) !== cli ||
        !(await lstat(marker)).isFile() || !(await lstat(token)).isFile() ||
        t3QuotaSource(path.dirname(profile))?.name !== "antigravity-oauth-token" ||
        !matchesLogin(readFileSync(token), digest)) throw rejected;
    for (const name of ["antigravity-oauth-token", "antigravity-oauth-token-unified"]) {
      if (lstatSync(path.join(cli, name), { throwIfNoEntry: false })) throw rejected;
    }
    const result = spawnSync("/usr/bin/secret-tool",
      ["lookup", "service", "gemini", "username", "antigravity-unified"],
      { timeout: 5000, maxBuffer: 65536, stdio: ["ignore", "pipe", "ignore"] });
    if (result.status !== 0 || !matchesLogin(result.stdout, digest)) throw rejected;
  } catch {
    throw rejected;
  }
}

async function discoverCombined(homeDir, profileId) {
  const profile = t3AntigravityDirectory(homeDir, profileId);
  const [t3, cli] = await Promise.all([
    inspectConversations(profile, "antigravity-acp"),
    inspectConversations(path.join(homeDir, ".gemini"), "antigravity-cli"),
  ]);
  if (!t3.files.length || !cli.files.length || t3.errors || cli.errors) {
    throw new Error("Both Antigravity sources must be readable.");
  }
  return {
    roots: { t3: true, cli: true }, files: [...new Set([...t3.files, ...cli.files])],
    unsupported: [...t3.unsupported, ...cli.unsupported], errors: 0, scope: "t3+cli",
    t3Candidates: 1, profileRequired: false, sourceFiles: { t3: t3.files.length, cli: cli.files.length },
  };
}

async function discoverDatabases(homeDir, t3Profile, scope) {
  if (scope === "t3+cli") return discoverCombined(homeDir, t3Profile);
  const defaultOnly = scope === "default";
  if (t3Profile) {
    if (defaultOnly) throw new Error("Antigravity source selection is ambiguous");
    const inventory = await inspectT3Profile(homeDir, t3Profile);
    return {
      ...inventory, roots: { t3: inventory.found }, scope: "t3",
      t3Candidates: Number(hasConversations(inventory)), profileRequired: false,
    };
  }
  const gemini = path.join(homeDir, ".gemini");
  const locations = standardStoragePaths(homeDir);
  const standardForbidden = () => forbiddenRelocationBases(homeDir, { excludeStandard: true });
  const [inventories, backup, t3] = await Promise.all([
    Promise.all(locations.map(([, base, storage]) =>
      inspectConversations(base, storage, {
        allowRelocatedStorage: true,
        getForbiddenBases: standardForbidden,
      }),
    )),
    inspectConversations(gemini, "antigravity-backup"),
    defaultOnly ? { profiles: [], errors: 0 } : discoverT3Profiles(homeDir),
  ]);
  const roots = { desktop: false, cli: false };
  const files = new Set();
  const unsupported = new Set(backup.unsupported);
  let defaultErrors = 0;
  for (const [index, inventory] of inventories.entries()) {
    const scope = locations[index][0];
    roots[scope] ||= inventory.found;
    defaultErrors += inventory.errors;
    for (const file of inventory.files) files.add(file);
    for (const file of inventory.unsupported) unsupported.add(file);
  }
  const defaultActive = inventories.some(hasConversations);
  for (const file of backup.files) {
    // A backup can contain copied data or a different account's history.
    if (!files.has(file)) unsupported.add(file);
  }
  const { profiles } = t3;
  const t3Candidates = profiles.length;
  const profileRequired = t3Candidates > 1 || (defaultActive && t3Candidates > 0);
  const selection = { hasDefault: defaultActive, profiles: profiles.map(({ id }) => id), required: profileRequired };
  if (!defaultActive && !defaultErrors && !t3.errors && t3Candidates === 1) {
    const { inventory } = profiles[0];
    return {
      ...inventory, roots: { t3: true }, scope: "t3", t3Candidates, profileRequired, selection,
      unsupported: [...new Set([...unsupported, ...inventory.unsupported])],
      errors: inventory.errors + backup.errors,
    };
  }
  return {
    files: [...files], roots, unsupported: [...unsupported],
    scope: !defaultActive && (profileRequired || t3.errors || t3Candidates > 0) ? null : "default",
    errors: defaultErrors + backup.errors + t3.errors,
    t3Candidates, profileRequired, selection,
  };
}

export async function antigravitySourceSelection(homeDir) {
  const { selection } = await discoverDatabases(homeDir);
  return selection;
}

function scanState({ profileRequired, files, sqlite, supportedFiles, failedFiles, unsupportedFiles,
  unsupportedSessions, invalidRows, unattributedCalls }) {
  if (profileRequired) return "profile_required";
  if (files && !sqlite) return "sqlite_unavailable";
  if (failedFiles || invalidRows || unattributedCalls) return "partial";
  if (supportedFiles) return unsupportedFiles || unsupportedSessions ? "partial" : "complete";
  return unsupportedFiles || unsupportedSessions ? "unsupported" : "no_source";
}

function decodeUsageRow(row, personal = false) {
  // A zero-length blob marks an empty generation slot.
  if (row.blob === "-") return null;
  if (!row.blob || !Number.isSafeInteger(row.idx)) throw new Error("Invalid Antigravity metadata row");
  const blob = typeof row.blob === "string" ? Buffer.from(row.blob, "hex") :
    Buffer.from(row.blob.buffer, row.blob.byteOffset, row.blob.byteLength);
  return row.kind === 0 ? parseGeneration(row.idx, blob, personal) : parseStep(row.idx, blob, personal);
}

export async function readAntigravityUsage({ homeDir, now, since, sqliteOnly = false, t3Profile, scope: requestedScope }) {
  const endTime = (now || new Date()).getTime();
  if (!Number.isFinite(endTime)) throw new RangeError("Invalid Antigravity scan time");
  const startTime = usageStartTime(since, endTime);
  const discovery = await discoverDatabases(homeDir, t3Profile, requestedScope);
  const { files, roots, errors, unsupported, scope, t3Candidates, profileRequired } = discovery;
  const runtime = await sqliteRuntime({ sqliteOnly });
  const calls = [];
  let failedFiles = errors;
  let supportedFiles = 0;
  let unsupportedFiles = 0;
  let invalidRows = 0;
  const verifiedConversations = new Set();
  if (runtime.mode) {
    const query = runtime.DatabaseSync ? queryNative : queryCli;
    for (const filePath of files.sort()) {
      const generations = [];
      const steps = [];
      try {
        const exists = query(runtime, filePath, (row) => {
          try {
            const metadata = decodeUsageRow(row);
            if (metadata) (row.kind === 0 ? generations : steps).push(metadata);
          } catch {
            invalidRows += 1;
          }
        });
        if (exists) {
          supportedFiles += 1;
          if (generations.length || steps.length) verifiedConversations.add(filePath.replace(SQLITE_FILE, ""));
        } else {
          unsupportedFiles += 1;
        }
      } catch {
        failedFiles += 1;
        continue;
      }
      const conversation = path.basename(filePath).replace(SQLITE_FILE, "");
      for (const call of callsFromRows(generations, steps, conversation)) calls.push(call);
    }
  }
  const { events, unattributedCalls, excludedCalls } = deduplicateCalls(calls, startTime, endTime);
  const coverage = {
    ...(discovery.sourceFiles ? { sourceFiles: discovery.sourceFiles } : {}),
    roots, sqlite: runtime.mode, scope, files: files.length, supportedFiles, failedFiles,
    unsupportedFiles, unsupportedSessions: unsupported.filter((filePath) =>
      !LEGACY_CONVERSATION_FILE.test(filePath) ||
      !verifiedConversations.has(filePath.replace(LEGACY_CONVERSATION_FILE, ""))).length, invalidRows,
    unattributedCalls, excludedCalls, t3Candidates,
  };
  const state = scanState({ ...coverage, profileRequired });
  return { events, ...coverage, state, complete: state === "complete" };
}

// Retained SQLite copies use the same conversation identity as the live file.
// Leave family discovery and its account boundaries unchanged.
const PERSONAL_DATABASE = /\.(?:db|sqlite3?)(?:\.(?:bak|backup|old))?$/i;
const CONVERSATION_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PERSONAL_ARCHIVE_AGE = 31 * 86_400_000;

function personalStem(file) {
  const stem = file.replace(PERSONAL_DATABASE, "");
  const name = path.basename(stem);
  return CONVERSATION_ID.test(name) ? path.join(path.dirname(stem), name.toLowerCase()) : stem;
}

const PERSONAL_STORAGE = /^antigravity(?:-(?:cli|ide|acp))?(?:[-_.](?:archive|backup|old|snapshot|\d{4})(?:[-_.].*)?)?$/i;
const CONVERSATION_STORAGE = /^(?:conversations|archived[-_]conversations)(?:[-_.].+)?$/i;
const ARCHIVE_STORAGE = /^(?:archive|backup)s?$/i;

// Personal collection is explicitly enabled by its caller. It uses only the
// selected local user's conversation stores and never resolves family logins.
async function discoverPersonalDatabases(home, failedSources) {
  const files = new Map();
  const legacy = new Map();
  const sidecars = new Map();
  const visited = new Set();
  const uid = process.getuid?.();

  async function resolve(candidate, source, directory) {
    let exists = false;
    try {
      let details = await lstat(candidate);
      exists = true;
      const linked = details.isSymbolicLink();
      const target = linked || directory ? await realpath(candidate) : candidate;
      if (linked) details = await lstat(target);
      if ((linked && uid !== undefined && details.uid !== uid) ||
          (directory && (!details.isDirectory() || isSameOrWithinDirectory(home, target) ||
            (linked && isSameOrWithinDirectory(path.dirname(candidate), target)))) ||
          (!directory && !details.isFile())) {
        failedSources.add(source);
        return null;
      }
      return target;
    } catch (error) {
      if (exists || error.code !== "ENOENT") failedSources.add(source);
      return null;
    }
  }

  async function entries(directory, source) {
    try {
      return await readdir(directory, { withFileTypes: true });
    } catch {
      failedSources.add(source);
      return [];
    }
  }

  async function scanConversations(candidate, source) {
    const pending = [candidate];
    while (pending.length) {
      const current = pending.pop();
      const directory = await resolve(current, source, true);
      if (!directory) {
        failedSources.add(source);
        continue;
      }
      if (visited.has(directory)) continue;
      visited.add(directory);
      const found = await entries(directory, source);
      for (const item of found) {
        const location = path.join(directory, item.name);
        if (item.isDirectory()) {
          pending.push(location);
        } else if (PERSONAL_DATABASE.test(item.name)) {
          const file = await resolve(location, source, false);
          if (!file || !PERSONAL_DATABASE.test(file)) failedSources.add(source);
          else if (!files.has(file)) files.set(file, source);
        } else if (LEGACY_CONVERSATION_FILE.test(item.name)) {
          legacy.set(location, source);
        } else if (SQLITE_WAL_FILE.test(item.name)) {
          sidecars.set(location, source);
        } else if (item.isSymbolicLink()) {
          try {
            if ((await stat(location)).isDirectory()) pending.push(location);
          } catch {
            failedSources.add(source);
          }
        }
      }
    }
  }

  async function scanStorage(directory, source) {
    const storage = await resolve(directory, source, true);
    if (!storage) {
      failedSources.add(source);
      return;
    }
    for (const item of await entries(storage, source)) {
      if (CONVERSATION_STORAGE.test(item.name) || ARCHIVE_STORAGE.test(item.name)) {
        const kind = item.name === "conversations" ? source : "archive";
        await scanConversations(path.join(storage, item.name), kind);
      }
    }
  }

  const desktopContainers = [
    [".gemini"], [".config"], ["Library", "Application Support"],
    ["AppData", "Roaming"], ["AppData", "Local"],
  ];
  for (const parts of desktopContainers) {
    const directory = await resolve(path.join(home, ...parts), "desktop", true);
    if (!directory) continue;
    for (const item of await entries(directory, "desktop")) {
      if (!PERSONAL_STORAGE.test(item.name)) continue;
      const source = /(?:archive|backup|old|snapshot|\d{4})/i.test(item.name) ? "archive" :
        /-(?:cli|acp)$/i.test(item.name) ? "cli" : "desktop";
      await scanStorage(path.join(directory, item.name), source);
    }
  }

  const t3 = await resolve(t3AntigravityBase(home), "t3", true);
  if (t3) {
    for (const item of await entries(t3, "t3")) {
      if (!item.isDirectory() && !item.isSymbolicLink()) continue;
      const profile = await resolve(path.join(t3, item.name), "t3", true);
      if (!profile) continue;
      await scanStorage(profile, "t3");
      for (const child of await entries(profile, "t3")) {
        if ((!child.isDirectory() && !child.isSymbolicLink()) ||
            CONVERSATION_STORAGE.test(child.name) || ARCHIVE_STORAGE.test(child.name)) continue;
        await scanStorage(path.join(profile, child.name), "t3");
      }
    }
  }
  return { files, legacy, sidecars };
}

// Only an unchanged, old CLI companion with a genuinely empty, readable
// migration database qualifies. Never infer event times or counts from file dates.
async function pendingLegacyArchive(runtime, file, database, now) {
  const cutoff = Number(now) - PERSONAL_ARCHIVE_AGE;
  const oldFile = (entry) => entry.isFile() && entry.size > 0 && entry.mtimeMs > 0 && entry.mtimeMs < cutoff;
  if (!oldFile(await lstat(file)) || !oldFile(await lstat(database))) return false;
  for (const suffix of ["-wal", "-journal"]) {
    try {
      const sidecar = await lstat(database + suffix);
      if (!sidecar.isFile() || sidecar.size) return false;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const sql = "SELECT NOT EXISTS(SELECT 1 FROM gen_metadata) AND NOT EXISTS(SELECT 1 FROM steps) AS empty;";
  if (!runtime.DatabaseSync) return sqliteCliQuery(runtime, database, sql).trim() === "1";
  const db = new runtime.DatabaseSync(database, { readOnly: true });
  try {
    db.exec(SQLITE_READ_PRAGMAS);
    return db.prepare(sql).get().empty === 1;
  } finally {
    db.close();
  }
}

export async function readPersonalAntigravity({ homeDir, now = Date.now(), emit, onIssue }) {
  const failedSources = new Set();
  function fail(source, reason) {
    failedSources.add(source);
    onIssue?.(source, reason);
  }
  let home;
  try {
    home = await realpath(homeDir);
  } catch (error) {
    if (error.code !== "ENOENT") fail("home", "discovery");
    return { files: 0, failedSources: [...failedSources] };
  }
  const { files, legacy, sidecars } = await discoverPersonalDatabases(home, failedSources);
  for (const source of failedSources) onIssue?.(source, "discovery");
  const calls = [];
  const verifiedFiles = new Set();
  const verifiedConversations = new Set();
  const emptyDatabases = new Map();
  const measuredSources = new Set();
  const runtime = files.size ? await sqliteRuntime() : null;
  let pendingArchives = 0;
  if (files.size) {
    if (!runtime.mode) fail("sqlite", "runtime");
    const query = runtime.DatabaseSync ? queryNative : queryCli;
    for (const [file, source] of files) {
      if (!runtime.mode) break;
      const generations = [];
      const steps = [];
      try {
        const supported = query(runtime, file, (row) => {
          try {
            const metadata = decodeUsageRow(row, true);
            if (metadata) (row.kind === 0 ? generations : steps).push(metadata);
          } catch {
            fail(source, "invalidRow");
          }
        });
        if (!supported) {
          // Interrupted conversation creation can leave an empty SQLite shell.
          if ((await lstat(file)).size > 0) fail(source, "unsupportedDatabase");
          continue;
        }
        const stem = personalStem(file);
        const conversation = path.basename(stem);
        const measured = callsFromRows(generations, steps, conversation, true);
        if (measured.some((call) => call.startedAt && Date.parse(call.startedAt) <= now)) {
          verifiedFiles.add(stem);
          verifiedConversations.add(conversation);
          measuredSources.add(source);
        } else if (source === "cli" && !generations.length && !steps.length && /\.db$/i.test(file)) {
          emptyDatabases.set(stem, file);
        }
        for (const call of measured) calls.push({ ...call, file, source });
      } catch {
        fail(source, "databaseRead");
      }
    }
  }
  for (const [file, source] of legacy) {
    const stem = personalStem(file.replace(LEGACY_CONVERSATION_FILE, ""));
    const name = path.basename(stem);
    if (verifiedFiles.has(stem) || (CONVERSATION_ID.test(name) && verifiedConversations.has(name))) continue;
    if (source === "cli" && /\.pb$/i.test(file) && CONVERSATION_ID.test(name) &&
        measuredSources.has(source) && emptyDatabases.has(stem)) {
      try {
        if (await pendingLegacyArchive(runtime, file, emptyDatabases.get(stem), now)) {
          pendingArchives++;
          onIssue?.(source, "pendingArchive");
          continue;
        }
      } catch {
        fail(source, "archiveCheck");
        continue;
      }
    }
    fail(source, "unverifiedLegacy");
  }
  for (const [file, source] of sidecars) {
    const database = file.replace(/-wal$/i, "");
    if (!files.has(database) && !await existingRealpath(database)) fail(source, "orphanWal");
  }
  for (const group of groupCalls(calls, true)) {
    const startedAt = group.time.startedAt;
    if (!startedAt) {
      fail(group.time.source, "missingTime");
      continue;
    }
    if (Date.parse(startedAt) > now) continue;
    const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens } = group.counts;
    emit({
      source: ANTIGRAVITY_SOURCE,
      model: group.model.model || "antigravity-unknown",
      startedAt, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens,
    });
  }
  return { files: files.size, failedSources: [...failedSources].sort(),
    ...(pendingArchives ? { pendingArchives } : {}) };
}

function agyExecutable(homeDir) {
  const directories = [path.join(homeDir, ".local", "bin")];
  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
    directories.push(path.join(local, "agy", "bin"));
  }
  return cliCandidates("agy", directories).next().value ?? null;
}

export async function antigravityDoctor(homeDir, t3Profile, { scope } = {}) {
  const { events, ...coverage } = await readAntigravityUsage({ homeDir, t3Profile, scope });
  return { ...coverage, agy: Boolean(agyExecutable(homeDir)) };
}

export function parseAntigravityQuota(value, observedAt = new Date()) {
  if (value?.status !== "SUCCESS" || value?.command?.name !== "usage") return null;
  const groups = value?.command?.data?.groups;
  if (!Array.isArray(groups) || Number.isNaN(observedAt.getTime())) return null;
  const windows = new Map();
  for (const group of groups) {
    const name = group?.name;
    if (typeof name !== "string" || !/\bgemini\b/i.test(name) ||
      !/^[a-z0-9][a-z0-9 .()+&/-]{0,47}$/i.test(name) ||
      !Array.isArray(group.buckets)) continue;
    for (const bucket of group.buckets) {
      const window = bucket?.window;
      const remainingFraction = bucket?.remaining_fraction;
      if (typeof window !== "string" || !/^[a-z0-9][a-z0-9_-]{0,31}$/i.test(window) ||
        typeof remainingFraction !== "number" || !Number.isFinite(remainingFraction) ||
        remainingFraction < 0 || remainingFraction > 1) continue;
      let resetAt = null;
      const time = bucket.reset_time;
      if (time !== undefined && time !== null && time !== "") {
        if (typeof time !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(time) ||
          !Number.isFinite(Date.parse(time))) continue;
        if (Date.parse(time) > 0) resetAt = new Date(time).toISOString();
      }
      const key = `${name}\n${window}`;
      if (!windows.has(key)) windows.set(key, { group: name, window, remainingFraction, resetAt });
    }
  }
  if (!windows.size || windows.size > 20) return null;
  return { observedAt: observedAt.toISOString(), windows: [...windows.values()] };
}

function t3QuotaSource(profile) {
  const regular = "antigravity-oauth-token";
  const unified = `${regular}-unified`;
  const session = `${unified}-session`;
  const unifiedLogin = ["", "1", "true", "on"].includes((process.env.AGY_UNIFIED_LOGIN ?? "").trim().toLowerCase());
  // T3 may relocate the ACP directory. Only copy a regular file from the selected profile.
  for (const directory of [
    path.join(profile, "antigravity-acp"),
    path.join(profile, "usage-home", ".gemini", "antigravity-cli"),
  ]) {
    const stat = (name) => lstatSync(path.join(directory, name), { throwIfNoEntry: false });
    const useUnified = unifiedLogin && Boolean(stat(session));
    const name = useUnified ? unified : regular;
    const source = stat(name);
    if (source?.isFile()) return { directory, name, session: useUnified ? session : null };
    // Never substitute a different login for a selected but incomplete session.
    if (useUnified || source) return null;
  }
  return null;
}

export async function readAntigravityQuota(homeDir, t3Profile, digest) {
  const agy = agyExecutable(homeDir);
  if (!agy) return null;
  if (!t3Profile) return runQuotaProbe(agy, homeDir);
  const source = t3QuotaSource(t3AntigravityDirectory(homeDir, t3Profile));
  if (!source) return null;
  const usageHome = mkdtempSync(path.join(tmpdir(), "lexmet-agy-usage-"));
  try {
    chmodSync(usageHome, 0o700);
    const cli = path.join(usageHome, ".gemini", "antigravity-cli");
    mkdirSync(cli, { recursive: true, mode: 0o700 });
    const target = path.join(cli, source.name);
    copyFileSync(path.join(source.directory, source.name), target, constants.COPYFILE_EXCL);
    chmodSync(target, 0o600);
    if (digest && !matchesLogin(readFileSync(target), digest)) return null;
    if (source.session) writeFileSync(path.join(cli, source.session), "", { mode: 0o600, flag: "wx" });
    // Await child exit before destroying the isolated home, including on timeout.
    return await runQuotaProbe(agy, usageHome, true);
  } finally {
    rmSync(usageHome, { recursive: true, force: true, maxRetries: 3 });
  }
}

function runQuotaProbe(agy, cwd, isolated = false) {
  let env;
  if (isolated) {
    env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (/^(?:GEMINI_.*|GOOGLE_API_KEY|GOOGLE_APPLICATION_CREDENTIALS|GOOGLE_CLOUD_.*|GOOGLE_GENAI_USE_VERTEXAI|GCLOUD_PROJECT|CLOUDSDK_CORE_PROJECT|AGY_ACP_.*)$/i.test(key)) {
        delete env[key];
      }
    }
    Object.assign(env, {
      HOME: cwd,
      USERPROFILE: cwd,
      SSH_CONNECTION: env.SSH_CONNECTION || "127.0.0.1 0 127.0.0.1 0",
      AGY_ACP_FORCE_FILE_STORAGE: "1",
      AGY_CLI_DISABLE_AUTO_UPDATE: "true",
    });
  }
  return new Promise((resolve) => {
    const args = isolated ? ["--log-file", devNull, "usage", "--json"] : ["usage", "--json"];
    const child = execFile(agy, args, {
      cwd, env,
      encoding: "utf8",
      timeout: 15_000,
      killSignal: "SIGKILL",
      maxBuffer: 256 * 1024,
      windowsHide: true,
    }, (error, stdout) => {
      if (error) return resolve(null);
      try {
        resolve(parseAntigravityQuota(JSON.parse(stdout)));
      } catch {
        resolve(null);
      }
    });
    child.stdin.end();
  });
}
