import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { readAntigravityUsage, readPersonalAntigravity } from "../src/antigravity.mjs";

const now = new Date("2026-12-25T12:00:00Z");
const historical = "2026-04-10T09:00:00.321Z";
const current = "2026-12-22T09:00:00.000Z";
const sqlite = await import("node:sqlite").catch(() => null);
const hasSqlite = sqlite || spawnSync("sqlite3", ["-init", devNull, "-version"]).status === 0;

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push(128 + value % 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function field(number, value) {
  if (typeof value === "number") return Buffer.concat([varint(number * 8), varint(value)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes]);
}

function message(...parts) {
  return Buffer.concat(parts.filter(Boolean));
}

function time(iso) {
  const millis = Date.parse(iso);
  return message(field(1, Math.floor(millis / 1000)), field(2, (millis % 1000) * 1e6));
}

function usage({ id, messageId, model = 0, input = 100 } = {}) {
  return message(
    field(1, model), field(2, input), field(3, 30), field(4, 40), field(5, 800),
    field(10, 12), id && field(11, id), messageId && field(7, messageId),
  );
}

function generation(tokens, { model, at = current, retries = [] } = {}) {
  return field(1, message(
    field(4, tokens), at && field(9, field(4, time(at))), model && field(19, model),
    ...retries.map((retry) => field(17, field(2, retry))),
  ));
}

function step(tokens, { model, at = current } = {}) {
  return message(tokens && field(9, tokens), field(1, time(at)), model && field(24, field(12, model)));
}

async function fixtureHome(t) {
  const home = await mkdtemp(path.join(tmpdir(), "lexmet-personal-agy-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}

async function database(storage, name, generations, steps = []) {
  const folder = path.join(storage, "conversations");
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, name);
  const sql = [
    "CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);",
    "CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB, payload TEXT);",
    ...generations.map(([index, blob]) => `INSERT INTO gen_metadata VALUES(${index}, X'${blob.toString("hex")}');`),
    ...steps.map(([index, blob]) => `INSERT INTO steps VALUES(${index}, X'${blob.toString("hex")}', 'PRIVATE BODY');`),
  ].join("\n");
  if (sqlite) {
    const db = new sqlite.DatabaseSync(file);
    try {
      db.exec(sql);
    } finally {
      db.close();
    }
  } else {
    const result = spawnSync("sqlite3", ["-init", devNull, "-batch", "-bail", file], { input: sql, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
  }
  return file;
}

test("personal Antigravity includes historic desktop, CLI, relocated T3, and archive calls once", { skip: !hasSqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const external = await fixtureHome(t);
  const gemini = path.join(homeDir, ".gemini");
  const desktop = path.join(gemini, "antigravity");
  const cli = path.join(gemini, "antigravity-cli");
  const archive = path.join(gemini, "antigravity-backup");
  const profiles = path.join(homeDir, ".t3", "userdata", "providers", "antigravity");
  const a = path.join(profiles, "a".repeat(64));
  const b = path.join(profiles, "b".repeat(64), "alternate-acp-data");
  const primary = usage({ id: "shared-response", messageId: "shared-local-message" });
  const first = await database(desktop, "desktop.db", [[1, generation(primary, { model: "Gemini 3.7 Flash (High)" })]]);
  const archiveOnly = usage({ messageId: "archive-local-only", input: 120 });
  const archiveDatabase = await database(archive, "old.db", [[1, generation(archiveOnly, { model: "Claude Sonnet 4", at: historical })]]);
  await copyFile(archiveDatabase, path.join(path.dirname(first), "old-renamed.sqlite"));
  await database(cli, "cli.db", [[1, generation(primary, { model: "gemini-3.7-flash-high" })],
    [2, generation(usage({ id: "future" }), { model: "gemini-3.7-flash-high", at: "2027-01-01T00:00:00Z" })]]);

  const moved = path.join(external, "moved-acp");
  await database(moved, "same-index.db", [[7, generation(usage({ id: "with-step-clock" }), { at: null })]],
    [[7, step(null, { at: historical })], [8, step(usage({ id: "third-party" }), { model: "Qwen/Qwen3-Coder", at: historical })]]);
  await mkdir(a, { recursive: true });
  await symlink(moved, path.join(a, "antigravity-acp"), "junction");
  await database(b, "numeric-model.sqlite3", [[2, generation(usage({ id: "numeric-model", model: 7123 }))]]);

  const alias = path.join(gemini, "antigravity-ide");
  await mkdir(alias, { recursive: true });
  await symlink(path.join(desktop, "conversations"), path.join(alias, "conversations"), "junction");
  await writeFile(path.join(desktop, "antigravity-oauth-token"), "unreadable credential fixture");

  const events = [];
  assert.deepEqual(await readPersonalAntigravity({ homeDir, now: now.getTime(), emit: (event) => events.push(event) }),
    { files: 6, failedSources: [] });
  assert.deepEqual(events.map(({ model }) => model).sort(), [
    "antigravity-model-7123", "antigravity-unknown", "claude-sonnet-4", "gemini-3.7-flash-high", "qwen/qwen3-coder",
  ]);
  assert.equal(events.filter(({ startedAt }) => startedAt === historical).length, 3);
  assert.equal(events.reduce((sum, { inputTokens, outputTokens }) => sum + inputTokens + outputTokens, 0), 4870);
  assert.deepEqual(events.find(({ model }) => model === "gemini-3.7-flash-high"), {
    source: "Antigravity", model: "gemini-3.7-flash-high", startedAt: current,
    inputTokens: 940, outputTokens: 30, cacheReadTokens: 800, cacheWriteTokens: 40, reasoningTokens: 18,
  });
  const family = await readAntigravityUsage({ homeDir, now, scope: "default" });
  assert.equal(family.events.length, 1);
  assert.equal(family.events[0].model, "gemini-3.7-flash-high");
  assert.equal(family.events[0].reasoningTokens, 0);
});

test("personal Antigravity reports source-level failures and retains independently read calls", { skip: !hasSqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const gemini = path.join(homeDir, ".gemini");
  const cli = path.join(gemini, "antigravity-cli");
  const archive = path.join(gemini, "antigravity-backup", "conversations");
  await mkdir(archive, { recursive: true });
  await writeFile(path.join(archive, "orphan.pb"), "unhandled legacy conversation");
  const primary = usage({ id: "real-response", messageId: "common-message" });
  const retry = usage({ id: "separate-retry", messageId: "common-message" });
  const valid = await database(cli, "valid.db", [[1, generation(primary, { model: "GPT-OSS-120b", retries: [primary, retry] })],
    [2, Buffer.from([255])]]);
  await writeFile(path.join(path.dirname(valid), "valid.pb"), "same conversation exported in legacy format");
  await writeFile(path.join(path.dirname(valid), "corrupt.db"), "corrupt database");

  const events = [];
  assert.deepEqual(await readPersonalAntigravity({ homeDir, now, emit: (event) => events.push(event) }),
    { files: 2, failedSources: ["archive", "cli"] });
  assert.equal(events.length, 2);
  assert.ok(events.every(({ model }) => model === "gpt-oss-120b"));
  assert.deepEqual(await readPersonalAntigravity({ homeDir: path.join(homeDir, "empty"), now, emit: assert.fail }),
    { files: 0, failedSources: [] });
});

test("personal Antigravity prefers the complete mirror of a measured call", { skip: !hasSqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const storage = path.join(homeDir, ".gemini", "antigravity");
  const id = "one-provider-call";
  await database(storage, "mirrored.db", [[7, generation(usage({ id }), { model: "gemini-3.7-flash-high" })]],
    [[7, step(usage({ id, input: 150 }), { model: "gemini-3.7-flash-high" })]]);

  const events = [];
  assert.deepEqual(await readPersonalAntigravity({ homeDir, now, emit: (event) => events.push(event) }),
    { files: 1, failedSources: [] });
  assert.deepEqual(events.map(({ inputTokens, outputTokens }) => inputTokens + outputTokens), [1020]);
  const family = await readAntigravityUsage({ homeDir, now, scope: "default" });
  assert.deepEqual(family.events.map(({ totalTokens }) => totalTokens), [970]);
});

test("personal diagnostics distinguish unreadable rows, unresolved files and missing times without leaking paths", { skip: !hasSqlite }, async (t) => {
  const { personalDailyUsage } = await import("../src/token-usage-collector.mjs");
  const homeDir = await fixtureHome(t);
  const storage = path.join(homeDir, ".gemini", "antigravity-cli");
  const db = await database(storage, "private-name.db", [
    [1, generation(usage({ id: "private-valid" }))],
    [2, generation(usage({ id: "private-undated" }), { at: null })],
    [3, Buffer.from([255])],
    [4, Buffer.from([255])],
  ]);
  await writeFile(path.join(path.dirname(db), "private-orphan.pb"), "unknown");
  const result = await personalDailyUsage(homeDir, new Map(), now.getTime());
  assert.deepEqual(result.failedSources, ["Antigravity"]);
  assert.deepEqual(result.antigravityIssues, {
    "cli.invalidRow": 2, "cli.unverifiedLegacy": 1, "cli.missingTime": 1,
  });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].totalTokens, 970);
  assert.doesNotMatch(JSON.stringify(result), /private-|antigravity-cli|lexmet-personal-agy-/);
});

test("personal reads committed WAL counters without an application checkpoint or double count", { skip: !sqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const storage = path.join(homeDir, ".gemini", "antigravity");
  const file = await database(storage, "journal.db", []);
  const writer = new sqlite.DatabaseSync(file);
  try {
    writer.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;");
    const insert = writer.prepare("INSERT INTO gen_metadata VALUES (?,?)");
    insert.run(1, generation(usage({ id: "committed" }), { at: historical }));
    writer.exec("BEGIN;");
    insert.run(2, generation(usage({ id: "uncommitted" })));
    async function scan() {
      const events = [];
      const result = await readPersonalAntigravity({ homeDir, now, emit: (event) => events.push(event) });
      assert.deepEqual(result.failedSources, []);
      assert.deepEqual(events.map((e) => e.startedAt), [historical]);
    }
    await scan();
    writer.exec("ROLLBACK; PRAGMA wal_checkpoint(TRUNCATE);");
    await scan();
  } finally {
    writer.close();
  }
});

test("empty CLI migration retains an explicit history gap until a measured copy appears, even across repeated scans", { skip: !hasSqlite }, async (t) => {
  const { personalDailyUsage } = await import("../src/token-usage-collector.mjs");
  const home = await fixtureHome(t);
  const cli = path.join(home, ".gemini", "antigravity-cli");
  const uuid = "a2345678-9abc-4abc-8abc-abc123456789";
  const file = await database(cli, uuid + ".db", []);
  const pb = path.join(path.dirname(file), uuid + ".pb");
  await writeFile(pb, "unverified legacy format");
  const old = new Date(historical);
  const scan = () => personalDailyUsage(home, new Map(), now.getTime());
  for (const f of [file, pb]) await utimes(f, old, old);
  assert.deepEqual((await scan()).failedSources, ["Antigravity"]); // no usable CLI calls
  const live = await database(cli, "current.db", [[1, generation(usage({ id: "live" }))]]);
  await utimes(pb, now, now);
  assert.deepEqual((await scan()).failedSources, ["Antigravity"]); // not an old archive
  await utimes(pb, old, old);
  for (let i = 0; i < 2; i++) {
    const result = await scan();
    assert.deepEqual(result.failedSources, []);
    assert.equal(result.pendingArchives, 1);
    assert.deepEqual(result.antigravityIssues, { "cli.pendingArchive": 1 });
    assert.deepEqual(result.events.map((event) => event.totalTokens), [970]);
  }
  const restored = await database(cli, uuid.toUpperCase() + ".db.bak",
    [[2, generation(usage({ id: "archived" }), { at: historical })]]);
  await copyFile(restored, path.join(path.dirname(live), uuid + ".sqlite.backup"));
  await copyFile(live, live + ".old");
  for (let i = 0; i < 2; i++) {
    const recovered = await scan();
    assert.deepEqual(recovered.failedSources, []);
    assert.equal(recovered.pendingArchives, undefined);
    assert.equal(recovered.antigravityIssues, undefined);
    assert.deepEqual(recovered.events.map((event) => event.totalTokens), [970, 970]);
  }
});

test("corrupt or non-metered companions do not certify an unread legacy file", { skip: !hasSqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const cli = path.join(homeDir, ".gemini", "antigravity-cli");
  const uuid = "a2345678-9abc-4abc-8abc-abc123456789";
  const file = await database(cli, uuid + ".db", [], [[1, step(null)]]);
  const pb = path.join(path.dirname(file), uuid + ".pb");
  await writeFile(pb, "legacy");
  await writeFile(file + ".old", "corrupt backup");
  for (const f of [file, pb]) await utimes(f, new Date(historical), new Date(historical));
  await database(cli, "live.db", [[1, generation(usage({ id: "live" }))]]);
  const reasons = [];
  const result = await readPersonalAntigravity({ homeDir, now, emit() {}, onIssue: (src, reason) => reasons.push(reason) });
  assert.deepEqual(result.failedSources, ["cli"]);
  assert.equal(result.pendingArchives, undefined);
  assert.deepEqual(reasons.sort(), ["databaseRead", "unverifiedLegacy"]);
});
