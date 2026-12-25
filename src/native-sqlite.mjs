import { lstatSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { StringDecoder } from "node:string_decoder";
import zlib from "node:zlib";

const DSH_FILENAME = /^session(?:\.v([1-9]\d*))?\.jsonl(\.zstd?)?$/;
const DSH_MAX_VERSION = 4;
const DSH_MAX_FILE_BYTES = 256 * 1024 * 1024;
const DSH_MAX_OUTPUT_BYTES = 512 * 1024 * 1024;
const MODEL_ID = /^[\p{L}\p{N}][\p{L}\p{N}_.:+-]*(?:\/[\p{L}\p{N}][\p{L}\p{N}_.:+-]*)*$/u;
const BILLING_FIELDS = ["inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "reasoningTokens"];

function existingPath(filename, directory) {
  let stat;
  try {
    stat = lstatSync(filename);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  if (stat.isSymbolicLink()) stat = statSync(filename);
  if (directory ? !stat.isDirectory() : !stat.isFile()) throw new Error("Unexpected log path type");
  return realpathSync(filename);
}

function directories(root) {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => path.join(root, entry.name))
    .filter((filename) => statSync(filename).isDirectory())
    .sort();
}

function dataRoots(homeDir, env) {
  const defaults = path.join(homeDir, ".local", "share");
  const configured = env.XDG_DATA_HOME?.trim();
  return [path.isAbsolute(configured || "") ? configured : defaults, defaults];
}

function count(value) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function isoTime(value) {
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) value = Number(value);
  if (typeof value === "number" && value > 0 && value < 1e12) value *= 1000;
  if (typeof value !== "string" && !(typeof value === "number" && value > 0)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function modelId(value) {
  if (typeof value === "string" && value.length <= 150 && MODEL_ID.test(value) && !/^[a-z]:\//i.test(value)) {
    return value;
  }
  return "unknown";
}

function event({ model, timestamp, input, output, cacheRead, cacheWrite, reasoning, reasoningInOutput = false }) {
  const startedAt = isoTime(timestamp);
  const cacheReadTokens = count(cacheRead);
  const cacheWriteTokens = count(cacheWrite);
  const inputTokens = count(input) + cacheReadTokens + cacheWriteTokens;
  const measuredOutput = count(output);
  const reasoningTokens = reasoningInOutput ? Math.min(measuredOutput, count(reasoning)) : count(reasoning);
  const outputTokens = measuredOutput + (reasoningInOutput ? 0 : reasoningTokens);
  const total = inputTokens + outputTokens;
  if (!Number.isSafeInteger(total)) throw new Error("Usage exceeds safe integer range");
  if (total === 0) return null;
  if (!startedAt) throw new Error("Usage lacks a valid timestamp");
  return { model: modelId(model), startedAt, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}

function storeRecord(records, sessionId, messageId, usage) {
  if (!usage) return;
  const key = sessionId && messageId ? JSON.stringify([sessionId, messageId]) : Symbol();
  const previous = records.get(key);
  if (!previous || usage.inputTokens + usage.outputTokens > previous.inputTokens + previous.outputTokens) {
    records.set(key, usage);
  }
}

function readDatabase(filename, visit) {
  // Load only when there is a database. Older supported runtimes must
  // still be able to start the updater and read their JSON sources.
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
  const db = new DatabaseSync(filename, { readOnly: true, timeout: 1500 });
  try {
    db.exec("PRAGMA trusted_schema = OFF");
    visit(db);
  } finally {
    db.close();
  }
}

const OPENCODE_SQL_FIELDS = `
  id AS messageId, session_id AS sessionId,
  json_extract(data, '$.tokens.input') AS input,
  json_extract(data, '$.tokens.output') AS output,
  json_extract(data, '$.tokens.cache.read') AS cacheRead,
  json_extract(data, '$.tokens.cache.write') AS cacheWrite,
  json_extract(data, '$.tokens.reasoning') AS reasoning`;

function readOpenCodeDatabase(filename, records) {
  readDatabase(filename, (db) => {
    const present = db.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table'
      AND name IN ('message', 'session_message')`).all();
    if (!present.length) throw new Error("Unknown OpenCode schema");
    const queries = {
      message: `SELECT ${OPENCODE_SQL_FIELDS},
        json_extract(data, '$.time.created') AS timestamp,
        COALESCE(json_extract(data, '$.modelID'), json_extract(data, '$.model.modelID')) AS model
        FROM message WHERE json_extract(data, '$.role') = 'assistant'`,
      session_message: `SELECT ${OPENCODE_SQL_FIELDS},
        COALESCE(json_extract(data, '$.time.created'), time_created) AS timestamp,
        COALESCE(json_extract(data, '$.model.id'), json_extract(data, '$.modelID')) AS model
        FROM session_message WHERE type = 'assistant'`,
    };
    for (const { name } of present) {
      for (const row of db.prepare(queries[name]).iterate()) {
        storeRecord(records, row.sessionId, row.messageId, event(row));
      }
    }
  });
}

function readOpenCodeJson(filename, sessionId, records) {
  const row = JSON.parse(readFileSync(filename, "utf8"));
  if (row?.role !== "assistant") return;
  const tokens = row.tokens;
  storeRecord(records, row.sessionID || sessionId, row.id || path.basename(filename, ".json"), event({
    model: row.modelID || row.model?.modelID || row.model?.id,
    timestamp: row.time?.created,
    input: tokens?.input,
    output: tokens?.output,
    cacheRead: tokens?.cache?.read,
    cacheWrite: tokens?.cache?.write,
    reasoning: tokens?.reasoning,
  }));
}

function readOpenCode(home, env, platform, progress) {
  const roots = dataRoots(home, env).map((root) => path.join(root, "opencode"));
  if (platform === "win32") {
    roots.push(path.join(env.LOCALAPPDATA?.trim() || path.join(home, "AppData", "Local"), "opencode"));
  }
  const records = new Map();
  const visited = new Set();
  for (const candidate of roots) {
    const root = existingPath(candidate, true);
    if (!root || visited.has(root)) continue;
    visited.add(root);
    const dbFile = existingPath(path.join(root, "opencode.db"), false);
    if (dbFile && !visited.has(dbFile)) {
      visited.add(dbFile);
      progress.files++;
      readOpenCodeDatabase(dbFile, records);
    }
    const storage = existingPath(path.join(root, "storage"), true);
    const legacy = storage && existingPath(path.join(storage, "message"), true);
    if (!legacy || visited.has(legacy)) continue;
    visited.add(legacy);
    for (const directory of directories(legacy)) {
      const sessionId = path.basename(directory);
      if (!sessionId.startsWith("ses_")) continue;
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (!entry.name.endsWith(".json") || !(entry.isFile() || entry.isSymbolicLink())) continue;
        const filename = path.join(directory, entry.name);
        const real = existingPath(filename, false);
        if (!real || visited.has(real)) continue;
        visited.add(real);
        progress.files++;
        readOpenCodeJson(filename, sessionId, records);
      }
    }
  }
  return records.values();
}

function readDevin(home, env, platform, progress) {
  const roots = platform === "win32"
    ? [path.join(env.APPDATA?.trim() || path.join(home, "AppData", "Roaming"), "Devin")]
    : dataRoots(home, env).map((root) => path.join(root, "devin"));
  const records = new Map();
  const visited = new Set();
  for (const root of roots) {
    const store = existingPath(root, true);
    const cli = store && existingPath(path.join(store, "cli"), true);
    const filename = cli && existingPath(path.join(cli, "sessions.db"), false);
    if (!filename || visited.has(filename)) continue;
    visited.add(filename);
    progress.files++;
    readDatabase(filename, (db) => {
      const sessionColumns = db.prepare("PRAGMA table_info(sessions)").all().map(({ name }) => name);
      const sessionModel = sessionColumns.includes("id") && sessionColumns.includes("model");
      const query = `SELECT m.session_id AS sessionId,
        json_extract(chat_message, '$.message_id') AS messageId,
        json_extract(chat_message, '$.metadata.created_at') AS timestamp,
        m.created_at AS fallbackTimestamp,
        json_extract(chat_message, '$.metadata.generation_model') AS model,
        json_extract(chat_message, '$.metadata.metrics.input_tokens') AS input,
        json_extract(chat_message, '$.metadata.metrics.output_tokens') AS output,
        json_extract(chat_message, '$.metadata.metrics.cache_read_tokens') AS cacheRead,
        json_extract(chat_message, '$.metadata.metrics.cache_creation_tokens') AS cacheWrite
        ${sessionModel ? ", s.model AS fallbackModel" : ""}
        FROM message_nodes m ${sessionModel ? "LEFT JOIN sessions s ON s.id = m.session_id" : ""}
        WHERE json_extract(chat_message, '$.role') = 'assistant'`;
      for (const row of db.prepare(query).iterate()) {
        storeRecord(records, row.sessionId, row.messageId, event({
          ...row,
          model: row.model || row.fallbackModel,
          timestamp: isoTime(row.timestamp) || row.fallbackTimestamp,
        }));
      }
    });
  }
  return records.values();
}

// DSH writes one Zstandard frame per durable append. Locate complete frames
// before decoding because the Node one-shot API ends after its first frame.
function* zstdFrames(bytes) {
  let offset = 0;
  while (offset + 4 <= bytes.length) {
    const start = offset;
    const magic = bytes.readUInt32LE(offset);
    offset += 4;
    if ((magic >>> 4) === 0x184d2a5) {
      if (offset + 4 > bytes.length) return;
      offset += 4 + bytes.readUInt32LE(offset);
      continue;
    }
    if (magic !== 0xfd2fb528) throw new Error("Invalid DSH archive frame");
    if (offset >= bytes.length) return;
    const descriptor = bytes[offset++];
    const singleSegment = (descriptor & 0x20) !== 0;
    const contentSizeFlag = descriptor >>> 6;
    const contentSizeBytes = contentSizeFlag === 0 ? Number(singleSegment) : 1 << contentSizeFlag;
    offset += Number(!singleSegment) + [0, 1, 2, 4][descriptor & 3] + contentSizeBytes;
    let finalBlock = false;
    while (!finalBlock) {
      if (offset + 3 > bytes.length) return;
      const header = bytes.readUIntLE(offset, 3);
      const type = (header >>> 1) & 3;
      if (type === 3) throw new Error("Invalid DSH archive block");
      offset += 3 + (type === 1 ? 1 : header >>> 3);
      finalBlock = (header & 1) !== 0;
    }
    if (descriptor & 4) offset += 4;
    if (offset > bytes.length) return;
    yield bytes.subarray(start, offset);
  }
}

function* sessionChunks(filename, compressed) {
  if (statSync(filename).size > DSH_MAX_FILE_BYTES) throw new Error("DSH log exceeds size limit");
  const bytes = readFileSync(filename);
  if (bytes.length > DSH_MAX_FILE_BYTES) throw new Error("DSH log exceeds size limit");
  if (!compressed) {
    yield bytes;
    return;
  }
  let decoded = 0;
  for (const frame of zstdFrames(bytes)) {
    const chunk = zlib.zstdDecompressSync(frame, { maxOutputLength: Math.max(1, DSH_MAX_OUTPUT_BYTES - decoded) });
    decoded += chunk.length;
    if (decoded > DSH_MAX_OUTPUT_BYTES) throw new Error("DSH archive exceeds size limit");
    yield chunk;
  }
}

function* sessionRecords(chunks) {
  const decoder = new StringDecoder("utf8");
  let tail = "";
  for (const chunk of chunks) {
    const text = tail + decoder.write(chunk);
    let start = 0;
    for (let end = text.indexOf("\n"); end >= 0; end = text.indexOf("\n", start)) {
      const line = text.slice(start, end).trim();
      if (line) yield JSON.parse(line);
      start = end + 1;
    }
    tail = text.slice(start);
  }
  // A writer may be in the middle of appending its final JSON record.
  const last = (tail + decoder.end()).trim();
  if (!last) return;
  let row;
  try {
    row = JSON.parse(last);
  } catch {
    return;
  }
  yield row;
}

function dshSessionFile(directory) {
  const choices = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    const match = DSH_FILENAME.exec(entry.name);
    if (!match) continue;
    choices.push({
      filename: path.join(directory, entry.name),
      version: Number(match[1] || 0),
      compressed: Boolean(match[2]),
    });
  }
  choices.sort((a, b) => b.version - a.version || Number(b.compressed) - Number(a.compressed));
  return choices[0];
}

function readDshSession(file) {
  if (file.version > DSH_MAX_VERSION) throw new Error("Unsupported DSH session version");
  let header;
  let inheritedCut = null;
  let size = 0;
  const messages = [];
  for (const row of sessionRecords(sessionChunks(file.filename, file.compressed))) {
    size++;
    if (!header) {
      if (row?.type !== "session" || typeof row.id !== "string" || !row.id || row.version !== file.version) {
        throw new Error("Invalid DSH session header");
      }
      header = { id: row.id, parentId: row.parentSession, seedLength: row.seedLength, isSeeded: row.isSeeded };
      continue;
    }
    const seq = Number.isSafeInteger(row?.seq) && row.seq >= 0 ? row.seq : null;
    if (file.version >= 2 && row?.type === "session/end-seed" && row.data?.inherited === true) {
      if (seq === null) throw new Error("Invalid DSH seed boundary");
      inheritedCut = seq;
    }
    if (row?.type !== "assistant/message" || !row.data?.usage) continue;
    const usage = row.data.usage;
    const message = row.data.message;
    const normalized = event({
      model: message?.source?.model,
      timestamp: row.time,
      input: usage.inputTokens,
      output: usage.outputTokens,
      cacheRead: usage.cacheReadTokens,
      cacheWrite: usage.cacheWriteTokens,
      reasoning: usage.reasoningTokens,
      reasoningInOutput: true,
    });
    if (normalized) messages.push({ id: message?.id, seq, event: normalized });
  }
  if (!header) throw new Error("Missing DSH session header");
  if (file.version >= 2 && header.isSeeded !== (inheritedCut !== null)) {
    throw new Error("Incomplete DSH seed metadata");
  }
  return {
    id: header.id,
    parentId: header.parentId,
    cut: file.version >= 2 ? inheritedCut : count(header.seedLength),
    version: file.version,
    size,
    messages,
  };
}

function* dshUsage(sessions) {
  for (const session of sessions.values()) {
    const parent = session.cut > 0 ? sessions.get(session.parentId) : null;
    const mixedVersions = parent && parent.version !== session.version;
    const index = new Map(parent?.messages.map((message) => [mixedVersions ? message.id : message.seq, message.event]));
    const records = new Map();
    for (const { seq, id, event: usage } of session.messages) {
      if (seq !== null && seq < session.cut) {
        const key = mixedVersions ? id : seq;
        const original = key != null ? index.get(key) : null;
        if (original && original.model === usage.model && BILLING_FIELDS.every((field) => original[field] === usage[field])) {
          continue;
        }
      }
      storeRecord(records, session.id, id, usage);
    }
    yield* records.values();
  }
}

function readDsh(home, env, _platform, progress) {
  const configured = env.DSH_HOME?.trim();
  let dshHome = configured || path.join(home, ".dsh");
  if (dshHome === "~") dshHome = home;
  if (/^~[\\/]/.test(dshHome)) dshHome = path.join(home, dshHome.slice(2));
  const dshRoot = existingPath(dshHome, true);
  const root = dshRoot && existingPath(path.join(dshRoot, "sessions"), true);
  const sessions = new Map();
  const visited = new Set();
  if (!root) return sessions.values();
  for (const project of directories(root)) {
    for (const directory of directories(project)) {
      const file = dshSessionFile(directory);
      if (!file) continue;
      const real = existingPath(file.filename, false);
      if (!real || visited.has(real)) continue;
      visited.add(real);
      progress.files++;
      const session = readDshSession({ ...file, filename: real });
      const old = sessions.get(session.id);
      if (!old || session.version > old.version || (session.version === old.version && session.size > old.size)) {
        sessions.set(session.id, session);
      }
    }
  }
  return dshUsage(sessions);
}

export async function readNativeSqlite({
  homeDir = homedir(),
  now = Date.now(),
  emit,
  env = process.env,
  platform = process.platform,
}) {
  const progress = { files: 0, failedSources: [] };
  const sources = [["OpenCode", readOpenCode], ["DeepSeek Harness", readDsh], ["Devin", readDevin]];
  for (const [source, reader] of sources) {
    let records;
    try {
      records = reader(homeDir, env, platform, progress);
    } catch {
      progress.failedSources.push(source);
      continue;
    }
    for (const record of records) {
      if (Date.parse(record.startedAt) <= now) emit({ source, ...record });
    }
  }
  return progress;
}
