import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { antigravitySqliteRuntime, readAntigravityUsage } from "../src/antigravity.mjs";

const now = new Date("2026-12-25T12:00:00.000Z");
const authorizedAt = "2026-09-02T08:23:41.123Z";
const later = "2026-09-03T08:23:41.173Z";
const sqlite = await import("node:sqlite").catch(() => null);
const { executable } = await antigravitySqliteRuntime({ sqliteOnly: true });
const hasSQLite = Boolean(sqlite || executable);

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push(value % 128 + 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function message(...fields) {
  return Buffer.concat(fields.filter(Boolean));
}

function field(number, value) {
  if (typeof value === "number") return message(varint(number * 8), varint(value));
  const bytes = Buffer.from(value);
  return message(varint(number * 8 + 2), varint(bytes.length), bytes);
}

function timestamp(iso) {
  const ms = Date.parse(iso);
  return message(field(1, Math.floor(ms / 1000)), field(2, (ms % 1000) * 1e6));
}

function generation(response, at, { model = 246, linkedStep, messageId } = {}) {
  const usage = message(field(1, model), field(2, 120), field(3, 5),
    response && field(11, response), messageId && field(7, messageId));
  return message(
    field(1, message(field(3, model), field(4, usage), at && field(9, field(4, timestamp(at))))),
    linkedStep && field(2, linkedStep),
  );
}

async function fixtureHome(t) {
  const homeDir = await mkdtemp(path.join(tmpdir(), "lexmet-agy-history-"));
  t.after(() => rm(homeDir, { recursive: true, force: true }));
  return homeDir;
}

function defaultRoot(homeDir, storage) {
  return path.join(homeDir, ".gemini", storage, "conversations");
}

function t3Root(homeDir, profile) {
  return path.join(homeDir, ".t3", "userdata", "providers", "antigravity", profile, "antigravity-acp", "conversations");
}

async function database(root, filename, generations, steps = []) {
  await mkdir(root, { recursive: true });
  const file = path.join(root, filename);
  const sql = [
    "CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);",
    "CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB);",
    ...generations.map(([index, blob]) =>
      `INSERT INTO gen_metadata VALUES (${index}, X'${blob.toString("hex")}');`),
    ...steps.map(([index, blob]) =>
      `INSERT INTO steps VALUES (${index}, X'${blob.toString("hex")}');`),
  ].join("\n");
  if (sqlite) {
    const db = new sqlite.DatabaseSync(file);
    try {
      db.exec(sql);
    } finally {
      db.close();
    }
  } else {
    const result = spawnSync(executable, ["-init", devNull, "-batch", "-bail", file], { encoding: "utf8", input: sql });
    assert.equal(result.status, 0, result.stderr);
  }
  return file;
}

test("family history includes its exact start and deduplicates old and recent records with the same IDs", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const boundary = generation("at-authorization", authorizedAt);
  const recently = generation("recent-call", now.toISOString());
  const desktop = await database(defaultRoot(homeDir, "antigravity"), "historical.db", [
    [1, generation("pre-authorization", "2026-09-02T08:23:41.122Z")],
    [2, boundary],
    [3, generation("explicit-step-link", null, { model: 312, linkedStep: 12 })],
    [4, recently],
  ], [[12, field(1, timestamp(later))]]);
  const cliRoot = defaultRoot(homeDir, "antigravity-cli");
  await database(cliRoot, "replica.sqlite", [[1, boundary], [2, recently]]);
  await writeFile(path.join(cliRoot, "replica.pb"), "legacy mirror fixture");
  const oldFileTime = new Date("2026-01-01T00:00:00.000Z");
  await utimes(desktop, oldFileTime, oldFileTime);

  const recent = await readAntigravityUsage({ homeDir, now });
  assert.deepEqual(recent.events.map(({ startedAt }) => startedAt), [now.toISOString()]);
  const options = { homeDir, now, since: "2026-09-02T16:23:41.123+08:00" };
  const history = await readAntigravityUsage(options);
  assert.equal(history.complete, true);
  assert.equal(history.supportedFiles, 2);
  assert.equal(history.unsupportedSessions, 0);
  assert.deepEqual(history.events.map(({ startedAt, model, totalTokens }) => [startedAt, model, totalTokens]), [
    [authorizedAt, "gemini-2.5-pro", 125],
    [later, "gemini-2.5-flash", 125],
    [now.toISOString(), "gemini-2.5-pro", 125],
  ]);
  assert.deepEqual(history.events.slice(-1), recent.events);
  assert.equal(new Set(history.events.map(({ eventId }) => eventId)).size, 3);
  const narrower = await readAntigravityUsage({ ...options, since: later });
  assert.deepEqual(narrower.events, history.events.slice(1));
  if (executable) {
    const fallback = await readAntigravityUsage({ ...options, sqliteOnly: true });
    assert.equal(fallback.sqlite, "sqlite3");
    assert.deepEqual(fallback.events, history.events);
  }
});

test("family history requires an eligible response, a verified clock and the selected source", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const t3Profile = "a".repeat(64);
  const selected = t3Root(homeDir, t3Profile);
  await database(selected, "selected.db", [
    [1, generation("eligible-historical-call", authorizedAt)],
    [2, generation("an-anthropic-call", authorizedAt, { model: 281 })],
    [3, generation(null, authorizedAt, { messageId: "provisional-only" })],
    [4, generation("has-no-verified-time", null)],
    [5, generation("future-call", "2026-12-25T12:00:00.001Z")],
  ], [[4, field(1, timestamp(authorizedAt))]]);
  await writeFile(path.join(selected, "legacy-only.pb"), "unsupported old format fixture");
  const other = generation("different-source-call", later);
  await database(t3Root(homeDir, "b".repeat(64)), "other.db", [[1, other]]);
  await database(defaultRoot(homeDir, "antigravity-cli"), "different-account.db", [[1, other]]);
  await database(defaultRoot(homeDir, "antigravity-backup"), "backup.db", [[1, other]]);

  const history = await readAntigravityUsage({ homeDir, now, since: authorizedAt, t3Profile });
  assert.deepEqual(history.roots, { t3: true });
  assert.equal(history.scope, "t3");
  assert.equal(history.files, 1);
  assert.equal(history.state, "partial");
  assert.equal(history.unsupportedSessions, 1);
  assert.equal(history.excludedCalls, 1);
  assert.equal(history.unattributedCalls, 3);
  assert.deepEqual(history.events.map(({ startedAt }) => startedAt), [authorizedAt]);
  assert.doesNotMatch(JSON.stringify(history), /eligible-historical-call|selected\.db|provisional-only/);
  const defaultHistory = await readAntigravityUsage({ homeDir, now, since: authorizedAt, scope: "default" });
  assert.equal(defaultHistory.files, 1);
  assert.equal(defaultHistory.unsupportedSessions, 1);
  assert.deepEqual(defaultHistory.events.map(({ startedAt }) => startedAt), [later]);
});

test("malformed history bounds fail closed", async (t) => {
  const homeDir = await fixtureHome(t);
  for (const since of [null, "", 0, "2026-09-02", "2026-09-02T08:23:41", "2026-02-30T08:23:41Z"]) {
    await assert.rejects(readAntigravityUsage({ homeDir, now, since }), /valid ISO timestamp/);
  }
});
