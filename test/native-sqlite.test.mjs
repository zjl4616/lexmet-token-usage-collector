import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const { DatabaseSync } = await import("node:sqlite").catch(() => ({}));
import test from "node:test";
import zlib from "node:zlib";
const { zstdCompressSync } = zlib;
import { readNativeSqlite } from "../src/native-sqlite.mjs";

const date = "2026-12-22T02:00:00.000Z";
const epoch = Date.parse(date);
const now = epoch + 3600_000;
const privateText = "合成隐私测试正文";
const privatePath = "/synthetic/unused/workspace";

function fixture(t) {
  const homeDir = mkdtempSync(path.join(tmpdir(), "lexmet-native-sqlite-"));
  t.after(() => rmSync(homeDir, { recursive: true, force: true }));
  return homeDir;
}

function write(filename, content) {
  mkdirSync(path.dirname(filename), { recursive: true });
  writeFileSync(filename, content);
}

function database(filename, schema) {
  mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(schema);
  return db;
}

async function read(homeDir, options) {
  const items = [];
  const status = await readNativeSqlite({ homeDir, now, env: {}, ...options, emit: (item) => items.push(item) });
  return { status, items };
}

function openCodeRecord(input, modelID = "model-a") {
  return {
    role: "assistant",
    time: { created: epoch },
    modelID,
    tokens: { input, output: 7, reasoning: 3, cache: { read: 4, write: 2 } },
    path: { root: privatePath },
    text: privateText,
  };
}

function expected(source, model, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens) {
  return { source, model, startedAt: date, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}

function devinRecord(metrics, extra = {}) {
  return {
    message_id: "one-message",
    role: "assistant",
    content: privateText,
    metadata: { metrics, created_at: date, generation_model: "devin-model", ...extra },
  };
}

function dshRecord(seq, id, inputTokens) {
  return {
    type: "assistant/message",
    time: epoch,
    seq,
    data: {
      message: { id, source: { model: "deepseek-v4-pro" }, content: privateText },
      usage: { inputTokens, outputTokens: 6, reasoningTokens: 2, cacheReadTokens: 5, cacheWriteTokens: 1 },
    },
  };
}

function lines(...records) {
  return records.map((record) => `${JSON.stringify(record)}\n`).join("");
}

function compress(text) {
  return zstdCompressSync(Buffer.from(text));
}

const openCodeSchema = `CREATE TABLE message(id TEXT, session_id TEXT, data TEXT);
  CREATE TABLE session_message(id TEXT, session_id TEXT, type TEXT, time_created INTEGER, data TEXT)`;
const devinSchema = `CREATE TABLE message_nodes(row_id INTEGER PRIMARY KEY, session_id TEXT, created_at INTEGER, chat_message TEXT);
  CREATE TABLE sessions(id TEXT PRIMARY KEY, model TEXT, working_directory TEXT)`;

test("missing native stores produce an empty successful scan", async (t) => {
  const home = fixture(t);
  assert.deepEqual(await read(home), { status: { files: 0, failedSources: [] }, items: [] });
});

test("OpenCode merges both SQLite schemas and legacy JSON with per-message deduplication", { skip: !DatabaseSync }, async (t) => {
  const home = fixture(t);
  const dataHome = path.join(home, "xdg");
  const root = path.join(dataHome, "opencode");
  const file = path.join(root, "opencode.db");
  const db = database(file, `PRAGMA journal_mode=WAL; ${openCodeSchema}`);
  try {
    db.prepare("INSERT INTO message VALUES (?, ?, ?)").run("duplicate", "ses_one", JSON.stringify(openCodeRecord(10)));
    db.prepare("INSERT INTO message VALUES (?, ?, ?)").run("user", "ses_one", JSON.stringify({ ...openCodeRecord(9999), role: "user" }));
    db.prepare("INSERT INTO session_message VALUES (?, ?, ?, ?, ?)").run(
      "duplicate", "ses_one", "assistant", epoch,
      JSON.stringify({ ...openCodeRecord(20), time: {}, model: { id: "vendor/model-v2" } }),
    );
    write(path.join(root, "storage", "message", "ses_one", "duplicate.json"), JSON.stringify(openCodeRecord(1)));
    write(path.join(root, "storage", "message", "ses_one", "legacy-only.json"), JSON.stringify(openCodeRecord(5, privatePath)));
    const future = openCodeRecord(50, "future-model");
    future.time.created = now + 1;
    write(path.join(root, "storage", "message", "ses_one", "future.json"), JSON.stringify(future));
    const before = readFileSync(file);
    const { status, items } = await read(home, { env: { XDG_DATA_HOME: dataHome } });
    assert.deepEqual(readFileSync(file), before);
    assert.deepEqual(status, { files: 4, failedSources: [] });
    assert.deepEqual(items, [
      expected("OpenCode", "vendor/model-v2", 26, 10, 4, 2, 3),
      expected("OpenCode", "unknown", 11, 10, 4, 2, 3),
    ]);
  } finally {
    db.close();
  }
});

test("Devin reads the Windows roaming store and deduplicates its SQLite message forest", { skip: !DatabaseSync }, async (t) => {
  const home = fixture(t);
  const appData = path.join(home, "AppData", "Roaming");
  const file = path.join(appData, "Devin", "cli", "sessions.db");
  const db = database(file, `PRAGMA journal_mode=WAL; ${devinSchema}`);
  try {
    db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run("session", "fallback-model", privatePath);
    const insert = db.prepare("INSERT INTO message_nodes(session_id, created_at, chat_message) VALUES (?, ?, ?)");
    const metrics = { input_tokens: 20, output_tokens: 9, cache_read_tokens: 5, cache_creation_tokens: 2 };
    const record = devinRecord(metrics, { generation_model: null, created_at: "invalid" });
    insert.run("session", epoch / 1000, JSON.stringify({ ...record, role: "user" }));
    insert.run("session", epoch / 1000, JSON.stringify(record));
    insert.run("session", epoch / 1000, JSON.stringify(record));
    const { status, items } = await read(home, { platform: "win32", env: { APPDATA: appData } });
    assert.deepEqual(status, { files: 1, failedSources: [] });
    assert.deepEqual(items, [expected("Devin", "fallback-model", 27, 9, 5, 2, 0)]);
  } finally {
    db.close();
  }
});

test("DeepSeek Harness reads successive Zstandard frames and excludes verified fork replay", { skip: !zstdCompressSync }, async (t) => {
  const home = fixture(t);
  const root = path.join(home, "custom-harness", "sessions", "project");
  const inherited = dshRecord(0, "stable-id", 12);
  write(path.join(root, "parent", "session.jsonl"), lines({ type: "session", id: "parent", version: 0, cwd: privatePath }, inherited));
  write(path.join(root, "child", "session.jsonl"), lines({ type: "session", id: "old", version: 0 }, dshRecord(0, "stale", 9999)));
  const header = { type: "session", id: "child", version: 4, parentSession: "parent", isSeeded: true, cwd: privatePath };
  const boundary = { type: "session/end-seed", seq: 11, data: { inherited: true } };
  const newMessage = dshRecord(12, "independent", 4);
  const newBytes = Buffer.from(lines(newMessage));
  const split = newBytes.indexOf(Buffer.from(privateText)) + 1;
  const metadataFrame = Buffer.alloc(9);
  metadataFrame.writeUInt32LE(0x184d2a50);
  metadataFrame.writeUInt32LE(1, 4);
  write(path.join(root, "child", "session.v4.jsonl.zstd"), Buffer.concat([
    compress(lines(header, { ...inherited, seq: 10 }, boundary)),
    metadataFrame,
    compress(newBytes.subarray(0, split)),
    compress(newBytes.subarray(split)),
    compress(lines(dshRecord(13, "torn", 9999))).subarray(0, 8),
  ]));
  write(path.join(root, "duplicate", "session.jsonl"), lines({ type: "session", id: "parent", version: 0 }));
  const { status, items } = await read(home, { env: { DSH_HOME: "~/custom-harness" } });
  assert.deepEqual(status, { files: 3, failedSources: [] });
  assert.deepEqual(items.sort((a, b) => b.inputTokens - a.inputTokens), [
    expected("DeepSeek Harness", "deepseek-v4-pro", 18, 6, 5, 1, 2),
    expected("DeepSeek Harness", "deepseek-v4-pro", 10, 6, 5, 1, 2),
  ]);
});

test("unreadable or unsupported stores report only their source and leave other sources usable", { skip: !DatabaseSync }, async (t) => {
  const home = fixture(t);
  const share = path.join(home, ".local", "share");
  write(path.join(share, "opencode", "opencode.db"), privateText);
  write(path.join(home, ".dsh", "sessions", "project", "session", "session.v5.jsonl"), privateText);
  const db = database(path.join(share, "devin", "cli", "sessions.db"), devinSchema);
  db.prepare("INSERT INTO message_nodes VALUES (?, ?, ?, ?)").run(1, "session", epoch / 1000,
    JSON.stringify(devinRecord({ output_tokens: 12 })));
  db.close();
  const { status, items } = await read(home, { platform: "linux" });
  assert.deepEqual(status, { files: 3, failedSources: ["OpenCode", "DeepSeek Harness"] });
  assert.deepEqual(items, [expected("Devin", "devin-model", 0, 12, 0, 0, 0)]);
});
