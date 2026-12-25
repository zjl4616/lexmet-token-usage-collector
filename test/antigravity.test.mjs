import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rename, rm, utimes, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseAntigravityQuota, readAntigravityUsage } from "../src/antigravity.mjs";

const collector = fileURLToPath(new URL("../src/token-usage-collector.mjs", import.meta.url));
const start = "2026-11-30T23:59:15.123Z";
const end = "2026-12-01T00:00:00.000Z";
const now = new Date("2026-12-09T00:00:00.000Z");
let sqlite;
try {
  sqlite = await import("node:sqlite");
} catch {
  // These fixtures can run through sqlite3 on earlier Node versions.
}
const cliAvailable = spawnSync("sqlite3", ["-init", devNull, "-version"]).status === 0;
const hasSQLite = Boolean(sqlite || cliAvailable);

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push(value % 128 + 128);
    value = Math.floor(value / 128);
  }
  bytes.push(value);
  return Buffer.from(bytes);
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

function usage({ response, localId = "synthetic-local-identifier", modelId = 1318, input = 100 } = {}) {
  return message(
    field(1, modelId), field(2, input), field(3, 100), field(4, 20), field(5, 800), field(6, 24),
    field(7, localId), field(9, 70), field(10, 30), response && field(11, response),
  );
}

function generation(primary, { at, model = "gemini-3.8-flash-n", retries = [], steps = [], extra } = {}) {
  return message(
    field(1, message(
      field(3, 1318), primary && field(4, primary), at && field(9, field(4, time(at))),
      ...retries.map((retry) => field(17, field(2, retry))), field(19, model),
      field(26, extra || "never include this model metadata marker"),
    )),
    steps.length > 0 && field(2, message(...steps.map(varint))),
  );
}

function step(primary, { at = start, finishedAt = end, model, retries = [] } = {}) {
  return message(
    at && field(1, time(at)), finishedAt && field(8, time(finishedAt)),
    primary && field(9, primary), model && field(24, field(12, model)),
    ...retries.map((retry) => field(28, field(2, retry))),
  );
}

async function database(home, scope, filename, { generationRows, stepRows }) {
  const folder = path.join(home, ".gemini", scope, "conversations");
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, filename);
  const statements = [];
  if (generationRows) {
    statements.push("CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);");
    for (const [index, blob] of generationRows) {
      statements.push(`INSERT INTO gen_metadata VALUES(${index}, X'${blob.toString("hex")}');`);
    }
  }
  if (stepRows) {
    statements.push("CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB, step_payload TEXT);");
    for (const [index, blob] of stepRows) {
      statements.push(`INSERT INTO steps VALUES(${index}, X'${blob.toString("hex")}', 'fixture private body');`);
    }
  }
  if (sqlite) {
    const db = new sqlite.DatabaseSync(file);
    try {
      db.exec(statements.join("\n"));
    } finally {
      db.close();
    }
  } else {
    const result = spawnSync("sqlite3", ["-init", devNull, "-batch", "-bail", file], {
      input: statements.join("\n"), encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
  return file;
}

async function fixtureHome(t) {
  const home = await mkdtemp(path.join(tmpdir(), "lexmet-agy-fixture-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}

test("T3 collection isolates a selected instance and handles long native generation metadata", { skip: !sqlite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const isolated = await fixtureHome(t);
  const t3Profile = "a".repeat(64);
  const file = await database(isolated, "antigravity-cli", "t3.db", {
    generationRows: [[1, generation(usage({ response: "selected-profile" }), {
      at: start, extra: Buffer.alloc(33 * 1024 * 1024),
    })]],
  });
  const conversations = path.join(homeDir, ".t3", "userdata", "providers", "antigravity",
    t3Profile, "antigravity-acp", "conversations");
  await mkdir(conversations, { recursive: true });
  await rename(file, path.join(conversations, "t3.db"));
  await database(homeDir, "antigravity-cli", "other-account.db", {
    generationRows: [[1, generation(usage({ response: "unselected-account", input: 900 }), { at: start })]],
  });
  const selected = await readAntigravityUsage({ homeDir, now, t3Profile });
  assert.deepEqual(selected.roots, { t3: true });
  assert.equal(selected.complete, true);
  assert.equal(selected.events.length, 1);
  assert.equal(selected.events[0].totalTokens, 1020);
  await assert.rejects(readAntigravityUsage({ homeDir, now, t3Profile: "../invalid" }), /实例标识无效/);
});

test("both Antigravity roots preserve call models, step start, real retries, and cache accounting", { skip: !hasSQLite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const secondHome = await fixtureHome(t);
  const primary = usage({ response: "synthetic-first-response" });
  const retry = usage({ response: "synthetic-retry-response" });
  const onlyStep = usage({ response: "only-on-cli", localId: "different" });
  const retired = usage({ response: "older-than-window", localId: "old" });
  const desktopFile = await database(homeDir, "antigravity", "desktop-copy.db", {
    generationRows: [
      [1, generation(primary, { retries: [primary, retry], steps: [43], extra: Buffer.alloc(2 * 1024 * 1024) })],
      [2, generation(retired, { at: "2026-10-30T00:00:00.000Z" })],
      [3, Buffer.alloc(0)],
    ],
    stepRows: [
      [1, step(null, { at: "2026-11-20T00:00:00.000Z" })],
      [43, step(primary, { retries: [primary, retry] })],
    ],
  });
  const content = await readFile(desktopFile);
  for (const destination of [homeDir, secondHome]) {
    await database(destination, "antigravity-cli", "different-conversation-name.db", {
      stepRows: [[43, step(primary, { model: "Gemini 3.8 Flash (High)" })],
        [100, step(onlyStep, { model: "gemini-4-hydrogen" })]],
    });
  }
  // An unrelated product root must not be read.
  await database(homeDir, "gemini", "other-source.db", {
    generationRows: [[1, generation(usage({ response: "outside-source" }), { at: start })]],
  });
  const result = await readAntigravityUsage({ homeDir, now });
  assert.deepEqual(result.roots, { desktop: true, cli: true });
  assert.equal(result.complete, true);
  assert.equal(result.supportedFiles, 2);
  assert.equal(result.events.length, 3);
  assert.deepEqual(await readFile(desktopFile), content);
  assert.equal(new Set(result.events.map((event) => event.eventId)).size, 3);
  assert.equal(result.events.filter((event) => event.model === "gemini-3.8-flash-n").length, 2);
  for (const event of result.events) {
    assert.match(event.eventId, /^agy-[a-f0-9]{64}$/);
    assert.equal(event.source, "Antigravity");
    assert.equal(event.provider, "Google");
    assert.equal(event.startedAt, start);
    assert.deepEqual(
      [event.inputTokens, event.cacheReadTokens, event.cacheWriteTokens,
        event.outputTokens, event.reasoningTokens, event.totalTokens],
      [920, 800, 20, 100, 70, 1020],
    );
  }
  const copy = await readAntigravityUsage({ homeDir: secondHome, now });
  assert.ok(copy.events.every((other) => result.events.some((event) => event.eventId === other.eventId)));
  assert.doesNotMatch(JSON.stringify(result.events), /synthetic-|desktop-copy|fixture private|never include/);
  if (cliAvailable) {
    const fallback = await readAntigravityUsage({ homeDir, now, sqliteOnly: true });
    assert.equal(fallback.sqlite, "sqlite3");
    assert.equal(fallback.complete, true);
    assert.deepEqual(fallback.events, result.events);
  }
});

test("coverage distinguishes a supported empty store, missing data, and unattributed calls", { skip: !hasSQLite }, async (t) => {
  const homeDir = await fixtureHome(t);
  assert.equal((await readAntigravityUsage({ homeDir, now })).complete, false);
  await database(homeDir, "antigravity-cli", "empty.db", { generationRows: [] });
  const empty = await readAntigravityUsage({ homeDir, now });
  assert.equal(empty.complete, true);
  assert.deepEqual(empty.events, []);
  await database(homeDir, "antigravity-cli", "no-clock.db", {
    generationRows: [[1, generation(usage({ response: "undated" }))]],
  });
  const partial = await readAntigravityUsage({ homeDir, now });
  assert.equal(partial.complete, false);
  assert.equal(partial.unattributedCalls, 1);
  assert.deepEqual(partial.events, []);
});

test("provisional IDs are held back and hosted third-party calls stay outside the Gemini scope", { skip: !hasSQLite }, async (t) => {
  const homeDir = await fixtureHome(t);
  const file = await database(homeDir, "antigravity-cli", "waiting-for-response.db", {
    generationRows: [
      [1, generation(usage(), { at: start })],
      [2, generation(usage({ response: "non-gemini" }), { model: "claude-opus-4-6", at: start })],
    ],
  });
  const first = await readAntigravityUsage({ homeDir, now });
  assert.equal(first.complete, false);
  assert.equal(first.unattributedCalls, 1);
  assert.equal(first.excludedCalls, 1);
  assert.deepEqual(first.events, []);
  await rm(file);
  await database(homeDir, "antigravity-cli", "waiting-for-response.db", {
    generationRows: [[1, generation(usage({ response: "confirmed-response" }), { at: start })]],
  });
  const completed = await readAntigravityUsage({ homeDir, now });
  assert.equal(completed.complete, true);
  assert.equal(completed.events.length, 1);
});

test("official quota JSON projects only valid grouped percentages and reset times", () => {
  const raw = {
    status: "SUCCESS",
    conversation_id: "sensitive-value",
    response: "some text",
    command: {
      name: "usage",
      data: {
        groups: [{ name: "Gemini Models", buckets: [
          { id: "internal-id", window: "weekly", remaining_fraction: 0, reset_time: "2026-12-09T08:00:00+08:00" },
          { window: "five_hour", remaining_fraction: 0.25, reset_time: "" },
          { window: "5h", remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" },
          { window: "out-of-range", remaining_fraction: 100 },
          { window: "uncertain", remaining_fraction: "0.8" },
          { window: "broken-date", remaining_fraction: 0.5, reset_time: "unparsed" },
        ] }, { name: "Claude/GPT Models", buckets: [{ window: "weekly", remaining_fraction: 0.7 }] }],
      },
    },
  };
  assert.deepEqual(parseAntigravityQuota(raw, now), {
    observedAt: now.toISOString(),
    windows: [
      { group: "Gemini Models", window: "weekly", remainingFraction: 0, resetAt: now.toISOString() },
      { group: "Gemini Models", window: "five_hour", remainingFraction: 0.25, resetAt: null },
      { group: "Gemini Models", window: "5h", remainingFraction: 1, resetAt: null },
    ],
  });
  assert.equal(parseAntigravityQuota({ ...raw, status: "ERROR" }, now), null);
  assert.equal(parseAntigravityQuota({ ...raw, command: { name: "usage" } }, now), null);
});

const transportFixture = `
import childProcess from "node:child_process";
import { appendFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const [filename, ...args] = process.argv.slice(1);
process.argv = [process.argv[0], filename, ...args];
if (process.env.AGY_FAST_BUSY_CHECK) {
  const now = Date.now();
  let steps = 0;
  Date.now = () => now + steps++ * 20_000;
}
const scheduler = (file) => ["launchctl", "systemctl", "schtasks"].includes(file);
if (process.env.AGY_MOCK_SCHEDULER || process.env.AGY_DISABLE_SQLITE_CLI) {
  const spawnSync = childProcess.spawnSync;
  const execFileSync = childProcess.execFileSync;
  childProcess.spawnSync = (file, args, options) => {
    if (process.env.AGY_MOCK_SCHEDULER && scheduler(file)) {
      appendFileSync(process.env.AGY_SCHEDULER_LOG, JSON.stringify({file,args}) + "\\n");
      return {status:0};
    }
    if (process.env.AGY_DISABLE_SQLITE_CLI && /^sqlite3(?:\\.exe)?$/i.test(path.basename(file))) return {status:1};
    return spawnSync(file, args, options);
  };
  childProcess.execFileSync = (file, args, options) => {
    if (process.env.AGY_MOCK_SCHEDULER && scheduler(file)) {
      appendFileSync(process.env.AGY_SCHEDULER_LOG, JSON.stringify({file,args}) + "\\n");
      return "";
    }
    return execFileSync(file, args, options);
  };
  syncBuiltinESMExports();
}
const cloudIds = new Set(JSON.parse(process.env.AGY_CLOUD || "[]"));
let calls = 0;
globalThis.fetch = async (url, request) => {
  const body = JSON.parse(request.body);
  appendFileSync(process.env.AGY_REQUEST_LOG, JSON.stringify({url,body}) + "\\n");
  if (url.endsWith("/devices/pair")) {
    const sameAccount = process.env.AGY_SAME_ACCOUNT === "1" &&
      request.headers.Authorization === "Bearer test-fixture-token";
    return Response.json({ok:true,data:{deviceToken:"test-fixture-token",sameAccount}});
  }
  if (url.endsWith("/devices/heartbeat") && body.requestAccountCheck) {
    const response = body.accountMatch ? process.env.AGY_CONFIRM : process.env.AGY_CHECK;
    return Response.json({ok:true,data:JSON.parse(response || "{}")});
  }
  if (url.endsWith("/antigravity/events") && body.verify) {
    const ids = body.verify.map(e => e.eventId);
    return Response.json({ok:true,data:{checked:ids.length,
      missing: process.env.AGY_CLOUD ? ids.filter(id => !cloudIds.has(id)) :
        !calls && process.env.AGY_MISSING ? ids : [],
      conflicts: process.env.AGY_CONFLICT ? ids : []}});
  }
  if (url.endsWith("/antigravity/events")) {
    calls += 1;
    if (calls === Number(process.env.AGY_FAIL_BATCH)) return Response.json({ok:false,message:"fixture temporary failure"},{status:503});
    const totalTokens = body.events.reduce((sum,event) => sum + event.totalTokens,0);
    if (process.env.AGY_CLOUD && !process.env.AGY_DROP_WRITES) {
      for (const e of body.events) cloudIds.add(e.eventId);
    }
    const mismatch = calls === Number(process.env.AGY_MISMATCH_BATCH);
    return Response.json({ok:true,data:{accepted:body.events.length,uniqueResponses:body.events.length,totalTokens:totalTokens + (mismatch ? 1 : 0)}});
  }
  if (url.endsWith("/devices/heartbeat")) return Response.json({ok:true,data:{}});
  if (url.endsWith("/usage-events/reconcile")) {
    if (process.env.AGY_FAIL_RECONCILE) return Response.json({ok:false},{status:503});
    return Response.json({ok:true,data:{accepted:body.events.length,manifestHash:body.manifest.sha256,verifiedTokens:body.events.reduce((n,e)=>n+e.totalTokens,0)}});
  }
  throw new Error("Unexpected URL in fixture request");
};
await import(pathToFileURL(filename).href);
`;

function fixtureRun(home, args, { env = {}, exitCode = 0, nodeArgs = [] } = {}) {
  const result = spawnSync(process.execPath, [...nodeArgs, "--input-type=module", "-e", transportFixture, collector, ...args], {
    timeout: 20_000,
    encoding: "utf8",
    env: {
      ...process.env,
      // No installed agy is invoked by this integration fixture.
      PATH: sqlite ? path.join(home, "empty-bin") : process.env.PATH,
      TOKEN_USAGE_HOME: home,
      TOKEN_USAGE_DATA_DIR: path.join(home, "output"),
      AGY_REQUEST_LOG: path.join(home, "requests.jsonl"),
      AGY_SCHEDULER_LOG: path.join(home, "scheduler.jsonl"),
      ...env,
    },
  });
  assert.equal(result.status, exitCode, result.stderr);
  return result;
}

function fixtureCommand(home, ...args) {
  return fixtureRun(home, args);
}

async function requestLog(home, includePreflight = false) {
  const file = path.join(home, "requests.jsonl");
  const requests = (await readFile(file, "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);
  await writeFile(file, "");
  const preflight = requests.filter(({ body }) => body.requestAccountCheck);
  for (const request of preflight) {
    assert.match(request.url, /\/devices\/heartbeat$/);
    assert.equal(request.body.accountMatchVersion, 1);
    assert.deepEqual(Object.keys(request.body).sort(), [...(request.body.accountMatch ? ["accountMatch"] : []),
      "accountMatchVersion", "collectorVersion", "requestAccountCheck"]);
  }
  return includePreflight ? requests : requests.filter(({ body }) => !body.requestAccountCheck);
}

test("opt-in is paired locally and coverage is sent only after all upload acknowledgements", {
  skip: !sqlite,
}, async (t) => {
  const home = await fixtureHome(t);
  const at = new Date().toISOString();
  const generationRows = Array.from({ length: 101 }, (_, index) => [
    index, generation(usage({ response: `response-${index}` }), { at }),
  ]);
  await database(home, "antigravity", "uplink.db", { generationRows });
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  fixtureCommand(home, "run", "--once");
  const disabled = await requestLog(home);
  assert.equal(disabled.some(({ url }) => url.endsWith("/antigravity/events")), false);
  const disabledHeartbeat = disabled.find(({ url }) => url.endsWith("/heartbeat")).body;
  assert.equal(disabledHeartbeat.collectorVersion, "0.5.2");
  assert.equal(disabledHeartbeat.antigravityStatus.state, "disabled");
  assert.equal(disabledHeartbeat.antigravityScannedAt, undefined);

  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity");
  await requestLog(home);
  fixtureRun(home, ["run", "--once"], { env: { AGY_FAIL_BATCH: "2" } });
  const failed = await requestLog(home);
  assert.deepEqual(failed.filter(({ url }) => url.endsWith("/antigravity/events")).map(({ body }) => body.events.length), [100, 1]);
  const failedHeartbeat = failed.find(({ url }) => url.endsWith("/heartbeat")).body;
  assert.equal(failedHeartbeat.antigravityScannedAt, undefined);
  assert.equal(failedHeartbeat.antigravityStatus.state, "upload_failed");
  assert.equal(failedHeartbeat.antigravityStatus.accepted, 100);
  assert.equal(failedHeartbeat.antigravityStatus.todayTokens, undefined);
  const statePath = path.join(home, "output", "antigravity-state.json");
  const checkpoint = await readFile(statePath, "utf8");
  assert.equal(Object.keys(JSON.parse(checkpoint).events).length, 100);

  fixtureRun(home, ["run", "--once"], { env: { AGY_MISMATCH_BATCH: "1" } });
  const retry = await requestLog(home);
  assert.equal(retry[0].body.events.length, 1);
  const unconfirmed = retry.find(({ url }) => url.endsWith("/heartbeat")).body;
  assert.equal(unconfirmed.antigravityStatus.state, "upload_failed");
  assert.equal(unconfirmed.antigravityStatus.accepted, 0);
  assert.equal(unconfirmed.antigravityScannedAt, undefined);
  assert.equal(await readFile(statePath, "utf8"), checkpoint);

  fixtureCommand(home, "run", "--once");
  const synced = await requestLog(home);
  assert.equal(synced[0].body.events.length, 1);
  assert.equal(Object.keys(JSON.parse(await readFile(statePath, "utf8")).events).length, 101);
  const heartbeat = synced[1].body;
  assert.equal(heartbeat.antigravityStatus.state, "complete");
  assert.match(heartbeat.antigravityScannedAt, /^\d{4}-\d\d-\d\dT/);
  assert.equal(heartbeat.antigravityScannedAt, heartbeat.antigravityStatus.observedAt);
  assert.deepEqual(
    ["files", "supportedFiles", "failedFiles", "invalidRows", "unattributedCalls"].map((key) => heartbeat.antigravityStatus[key]),
    [1, 1, 0, 0, 0],
  );
  const eventDate = new Date(Date.parse(at) + 8 * 3600_000).toISOString().slice(0, 10);
  const todays = heartbeat.antigravityStatus.todayDate === eventDate ? 101 : 0;
  assert.equal(heartbeat.antigravityStatus.todayResponses, todays);
  assert.equal(heartbeat.antigravityStatus.todayTokens, todays * 1020);
  fixtureCommand(home, "run", "--once");
  const unchanged = await requestLog(home);
  assert.equal(unchanged.length, 1);
  assert.match(unchanged[0].body.antigravityScannedAt, /^\d{4}-\d\d-\d\dT/);
  assert.equal(unchanged[0].body.antigravityStatus.todayTokens, unchanged[0].body.antigravityStatus.todayResponses * 1020);
});

test("Antigravity-only pairing uploads only usage at or after the configured time", {
  skip: !sqlite,
}, async (t) => {
  const home = await fixtureHome(t);
  const start = Date.now() - 60_000;
  const since = new Date(start).toISOString();
  await database(home, "antigravity", "scope.db", { generationRows: [
    [1, generation(usage({ response: "before" }), { at: new Date(start - 1).toISOString() })],
    [2, generation(usage({ response: "since" }), { at: since })],
  ] });
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity-only", "--antigravity-since", since);
  await requestLog(home);
  fixtureCommand(home, "run", "--once");
  const requests = await requestLog(home);
  assert.deepEqual(requests.map(({ url }) => url.slice(url.lastIndexOf("/"))), ["/events", "/heartbeat"]);
  assert.deepEqual(requests[0].body.events.map(({ startedAt }) => startedAt), [since]);
  const heartbeat = requests[1].body;
  assert.equal(heartbeat.antigravityStatus.coverageSince, since);
  const preview = fixtureCommand(home, "preview");
  assert.match(preview.stdout, /Antigravity preview since .*: 1 calls, 1,020 tokens/);
  assert.match(preview.stdout, /Other usage sources: disabled/);
  assert.doesNotMatch(preview.stdout, /日记录累计/);
  assert.deepEqual(await requestLog(home), []);
  await assert.rejects(readFile(path.join(home, "output", "state.json")), { code: "ENOENT" });
});

async function fixtureConfig(home) {
  return JSON.parse(await readFile(path.join(home, "output", "config.json"), "utf8"));
}

test("one-command repair preserves binding and updates the scheduler even when there's no data source", async (t) => {
  const home = await fixtureHome(t);
  const env = { AGY_MOCK_SCHEDULER: "1" };
  const unpaired = fixtureRun(home, ["repair-antigravity", "--check"], { env, exitCode: 1 });
  assert.match(unpaired.stderr, /No existing device pairing found/);
  await assert.rejects(readFile(path.join(home, "output", "status.json")), { code: "ENOENT" });
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  const original = await fixtureConfig(home);
  await requestLog(home);

  fixtureRun(home, ["repair-antigravity", "--check"], { env });
  assert.deepEqual(await fixtureConfig(home), original);
  const repaired = fixtureRun(home, ["repair-antigravity"], { env, exitCode: 2 });
  assert.match(repaired.stdout, /Antigravity status: no_source/);
  assert.match(repaired.stdout, /Background task installed/);
  const after = await fixtureConfig(home);
  assert.deepEqual(after, { ...original, antigravity: true });
  const backup = await readFile(path.join(home, "output", "config.json.before-antigravity-repair"), "utf8");
  assert.deepEqual(JSON.parse(backup), original);
  const requests = await requestLog(home);
  assert.equal(requests.some(({ url }) => url.endsWith("/devices/pair")), false);
  assert.equal(requests.find(({ url }) => url.endsWith("/heartbeat")).body.antigravityStatus.state, "no_source");
  const scheduler = (await readFile(path.join(home, "scheduler.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
  const installed = new Set(["bootstrap", "restart", "/Create"]);
  assert.ok(scheduler.some(({ args }) => args.some((argument) => installed.has(argument))));
  fixtureRun(home, ["repair-antigravity"], { env, exitCode: 2 });
  assert.deepEqual(await fixtureConfig(home), after);
  assert.equal(await readFile(path.join(home, "output", "config.json.before-antigravity-repair"), "utf8"), backup);
});

test("repair keeps the chosen scope when an existing sync holds the lock, ready for the next scheduled run", {
  skip: !sqlite,
}, async (t) => {
  const home = await fixtureHome(t);
  await database(home, "antigravity", "usage.db", { generationRows: [] });
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  await requestLog(home);
  const lock = path.join(home, "output", ".sync-lock");
  await mkdir(lock);
  await writeFile(path.join(lock, `${process.pid}-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`), "");
  const result = fixtureRun(home, ["repair-antigravity", "--antigravity-t3-profile", "default"], {
    env: { AGY_FAST_BUSY_CHECK: "1", AGY_MOCK_SCHEDULER: "1" },
    exitCode: 2,
  });
  assert.match(result.stdout, /already running/);
  assert.equal((await fixtureConfig(home)).antigravity, true);
  assert.equal((await fixtureConfig(home)).antigravityScope, "default");
  assert.deepEqual(await requestLog(home), []);
  await rm(lock, { recursive: true });
  fixtureCommand(home, "run", "--once");
  const requests = await requestLog(home);
  assert.equal(requests.find(({ url }) => url.endsWith("/heartbeat")).body.antigravityStatus.state, "complete");
});

test("a same-account re-pair retains local opt-in, scope and start, while a new account requires explicit opt-in", async (t) => {
  const home = await fixtureHome(t);
  const since = new Date(Date.now() - 60_000).toISOString();
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity-only", "--antigravity-since", since,
    "--antigravity-t3-profile", "default");
  fixtureRun(home, ["pair", "--code", "TEST-CODE"], { env: { AGY_SAME_ACCOUNT: "1" } });
  const retained = await fixtureConfig(home);
  assert.equal(retained.antigravity, true);
  assert.equal(retained.antigravityOnly, true);
  assert.equal(retained.antigravityScope, "default");
  assert.equal(retained.antigravitySince, since);
  assert.equal((await requestLog(home)).some(({ body }) => Object.hasOwn(body, "antigravityScope")), false);

  fixtureRun(home, ["pair", "--code", "TEST-CODE", "--no-antigravity"], { env: { AGY_SAME_ACCOUNT: "1" } });
  const optedOut = await fixtureConfig(home);
  assert.equal(optedOut.antigravity, false);
  assert.equal(optedOut.antigravityOnly, true);
  assert.equal(optedOut.antigravityScope, "default");
  assert.equal(optedOut.antigravitySince, since);
  await requestLog(home);
  fixtureCommand(home, "run", "--once");
  const optedOutRequests = await requestLog(home);
  assert.equal(optedOutRequests.length, 1);
  assert.equal(optedOutRequests[0].body.antigravityStatus.state, "disabled");
  fixtureRun(home, ["repair-antigravity", "--no-antigravity"], { exitCode: 1 });
  assert.deepEqual(await fixtureConfig(home), optedOut);

  fixtureCommand(home, "pair", "--code", "OTHER-CODE");
  const other = await fixtureConfig(home);
  assert.equal(other.antigravity, false);
  assert.equal(other.antigravityOnly, undefined);
  assert.equal(other.antigravityScope, undefined);
  assert.equal(other.antigravitySince, undefined);
});

test("mixed accounts require explicit selection before any Antigravity usage or quota is uploaded", { skip: !sqlite }, async (t) => {
  const home = await fixtureHome(t);
  const separate = await fixtureHome(t);
  const profile = "a".repeat(64);
  const at = new Date().toISOString();
  await database(home, "antigravity", "desktop.db", {
    generationRows: [[1, generation(usage({ response: "private-default" }), { at })]],
  });
  const detached = await database(separate, "antigravity", "t3.db", {
    generationRows: [[1, generation(usage({ response: "private-t3", input: 900 }), { at })]],
  });
  const t3 = path.join(home, ".t3", "userdata", "providers", "antigravity", profile, "antigravity-acp", "conversations");
  await mkdir(t3, { recursive: true });
  await rename(detached, path.join(t3, "t3.db"));
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  const original = await fixtureConfig(home);
  assert.equal(fixtureCommand(home, "antigravity-profiles").stdout.trim(), profile);
  await requestLog(home);
  const env = { AGY_MOCK_SCHEDULER: "1" };
  fixtureRun(home, ["repair-antigravity"], { env, exitCode: 2 });
  const ambiguous = await requestLog(home);
  const ambiguousHeartbeat = ambiguous.find(({ url }) => url.endsWith("/heartbeat")).body;
  assert.equal(ambiguous.some(({ url }) => url.endsWith("/events")), false);
  assert.equal(ambiguousHeartbeat.antigravityStatus.state, "profile_required");
  assert.equal(ambiguousHeartbeat.antigravityStatus.todayResponses, undefined);
  assert.equal(ambiguousHeartbeat.antigravityQuota, undefined);
  assert.equal(ambiguousHeartbeat.antigravityScannedAt, undefined);

  fixtureRun(home, ["repair-antigravity", "--antigravity-t3-profile", profile], { env });
  const selected = await requestLog(home);
  assert.deepEqual(selected.find(({ url }) => url.endsWith("/events")).body.events.map(({ totalTokens }) => totalTokens), [1820]);
  assert.doesNotMatch(JSON.stringify(selected), new RegExp(profile));
  const selectedConfig = await fixtureConfig(home);
  assert.equal(selectedConfig.antigravityT3Profile, profile);
  assert.equal(selectedConfig.antigravityOnly, undefined);
  assert.equal(selectedConfig.deviceToken, original.deviceToken);
  assert.equal(selectedConfig.deviceId, original.deviceId);
  assert.equal(selectedConfig.pairedAt, original.pairedAt);

  fixtureRun(home, ["repair-antigravity", "--antigravity-t3-profile", "default"], { env });
  const desktop = await requestLog(home);
  assert.deepEqual(desktop.find(({ url }) => url.endsWith("/events")).body.events.map(({ totalTokens }) => totalTokens), [1020]);
  assert.equal((await fixtureConfig(home)).antigravityT3Profile, undefined);
  assert.equal((await fixtureConfig(home)).antigravityScope, "default");
});

test("missing SQLite signals unavailable while preserving normal sync and the installed schedule", {
  skip: !sqlite || !process.allowedNodeEnvironmentFlags.has("--no-experimental-sqlite"),
}, async (t) => {
  const home = await fixtureHome(t);
  await database(home, "antigravity", "usage.db", { generationRows: [] });
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  await requestLog(home);
  const result = fixtureRun(home, ["repair-antigravity"], {
    exitCode: 2,
    nodeArgs: ["--no-experimental-sqlite"],
    env: { AGY_DISABLE_SQLITE_CLI: "1", AGY_MOCK_SCHEDULER: "1" },
  });
  assert.match(result.stderr, /SQLite unavailable/);
  const requests = await requestLog(home);
  assert.equal(requests.find(({ url }) => url.endsWith("/heartbeat")).body.antigravityStatus.state, "sqlite_unavailable");
  assert.ok(requests.some(({ url }) => url.endsWith("/usage-events/reconcile")));
  assert.match(result.stdout, /Background task installed/);
});

test("a normal usage reconcile failure preserves successful Antigravity status and sends its heartbeat", {
  skip: !sqlite,
}, async (t) => {
  const home = await fixtureHome(t);
  await database(home, "antigravity", "usage.db", { generationRows: [] });
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity");
  await requestLog(home);
  fixtureRun(home, ["run", "--once"], { exitCode: 1, env: { AGY_FAIL_RECONCILE: "1" } });
  const requests = await requestLog(home);
  assert.equal(requests.find(({ url }) => url.endsWith("/heartbeat")).body.antigravityStatus.state, "complete");
  const local = JSON.parse(await readFile(path.join(home, "output", "status.json"), "utf8"));
  assert.equal(local.ok, false);
  assert.equal(local.antigravity.state, "complete");
  assert.match(local.usageError, /HTTP 503/);
});

test("family checks a selected login, repairs lost ACKs, flags conflicts and isolates an account switch", {
  skip: !sqlite,
}, async (t) => {
  const home = await fixtureHome(t);
  const at = new Date(Date.now() - 1000).toISOString();
  await database(home, "antigravity-cli", "login.db", {
    generationRows: [[1, generation(usage({ response: "login-check" }), { at })]],
  });
  const file = path.join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token");
  const login = (email) => writeFile(file, JSON.stringify({ id_token_email: email, other: "private-material" }));
  const bindingId = "816ad0a0-bd95-4909-8722-117075884db4";
  const expectedDigest = createHash("sha256").update(bindingId + "\nalpha@example.com").digest("hex");
  const AGY_CHECK = JSON.stringify({ ledgerVersion: 1, accountCheck: { bindingId, expectedDigest } });
  const run = async (env = {}) => {
    fixtureRun(home, ["run", "--once"], { env: { AGY_CHECK, ...env } });
    const messages = await requestLog(home, true);
    assert.equal(messages[0].body.requestAccountCheck, true);
    assert.doesNotMatch(JSON.stringify(messages), /@example|private-material|expectedDigest|oauth-token/);
    const heartbeat = messages.find((message) => message.body.antigravityStatus).body;
    return { status: heartbeat.antigravityStatus, heartbeat,
      batches: messages.filter(({ body }) => body.events), checks: messages.filter(({ body }) => body.verify) };
  };
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity-only");
  await requestLog(home);
  await login(" Alpha@example.com ");
  const first = await run({ AGY_MISSING: "1" });
  assert.equal(first.status.accountCheck.state, "matched");
  assert.equal(first.batches[0].body.accountCheck.state, "matched");
  assert.equal(first.checks.length, 2);
  assert.equal(first.status.ledger.repaired, 0);
  assert.equal((await run({ AGY_MISSING: "1" })).status.ledger.repaired, 1);
  const conflict = await run({ AGY_CONFLICT: "1" });
  assert.equal(conflict.status.state, "partial");
  assert.equal(conflict.status.ledger.conflicts, 1);
  assert.equal(conflict.batches.length, 0);
  assert.equal(conflict.heartbeat.antigravityScannedAt, undefined);
  await rm(file);
  assert.equal((await run()).status.accountCheck.state, "unavailable");
  await login("other@example.com");
  const mismatch = await run({ AGY_MISSING: "1" });
  assert.equal(mismatch.batches.length + mismatch.checks.length, 0);
  assert.equal(mismatch.status.accountCheck.state, "mismatch");
  assert.equal(mismatch.heartbeat.antigravityQuota, undefined);
  await login("alpha@example.com");
  const returned = await run({ AGY_MISSING: "1" });
  assert.ok(returned.status.coverageSince > at);
  assert.equal(returned.batches.length, 0);
  assert.equal((await run()).status.coverageSince, returned.status.coverageSince);
});

test("family roster only confirms a local candidate, re-checks the binding and pauses on switches", {
  skip: !sqlite,
}, async t => {
  const home = await fixtureHome(t);
  const at = new Date(Date.now() - 1000).toISOString();
  await database(home, "antigravity-cli", "login.db", {
    generationRows: [[1, generation(usage({ response: "roster" }), { at })]],
  });
  const file = path.join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token");
  const login = (email) => writeFile(file, JSON.stringify({ id_token_email: email, other: "private-material" }));
  const hash = (x) => createHash("sha256").update(x).digest("hex");
  const id = "816ad0a0-bd95-4909-8722-117075884db4";
  const salt = hash("one installation");
  const email = "alpha@example.com";
  const choices = [hash("candidate\n" + salt + "\n" + email)];
  const offer = { accountMatch: { id, salt, choices } };
  const bindingId = "888ad0a0-bd95-4909-8722-117075884db4";
  const final = { ledgerVersion: 1, accountCheck: {
    bindingId, expectedDigest: hash(bindingId + "\n" + email), requireMatch: true,
  } };
  const run = async (first = offer, second = final) => {
    fixtureRun(home, ["run", "--once"], { env: { AGY_CHECK: JSON.stringify(first), AGY_CONFIRM: JSON.stringify(second), AGY_MISSING: "1" } });
    const requests = await requestLog(home, true);
    assert.doesNotMatch(JSON.stringify(requests), /@example|private-material|expectedDigest|oauth-token|choices|salt/);
    return { replies: requests.filter(r => r.body.accountMatch).map(r => r.body.accountMatch),
      traffic: requests.filter(r => r.body.events || r.body.verify),
      check: requests.find(r => r.body.antigravityStatus).body.antigravityStatus.accountCheck };
  };
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity-only");
  await requestLog(home);
  const missing = await run();
  assert.deepEqual(missing, { replies: [], traffic: [], check: { state: "unavailable", bindingId: id } });
  await login(" ALPHA@example.com ");
  const success = await run();
  assert.deepEqual(success.replies, [{ id, proof: hash("confirm\n" + salt + "\n" + email) }]);
  assert.equal(success.check.state, "matched");
  assert.equal(success.traffic.some(r => r.body.events && r.body.accountCheck.bindingId === bindingId), true);
  assert.equal((await run(final)).replies.length, 0);
  await rm(file);
  assert.equal((await run(final)).traffic.length, 0);
  await login("unlisted@example.com");
  const outside = await run();
  assert.deepEqual(outside, { replies: [], traffic: [], check: { bindingId: id, state: "mismatch", reason: "outside" } });
  assert.equal((await run(final)).check.state, "mismatch");
  await login(email);
  const conflict = await run(offer, { matchConflict: true });
  assert.equal(conflict.check.reason, "conflict");
  assert.equal(conflict.traffic.length, 0);
  const changed = await run(offer, { accountCheck: { ...final.accountCheck, expectedDigest: hash("changed") } });
  assert.equal(changed.check.state, "mismatch");
  assert.equal(changed.traffic.length, 0);
  await mkdir(path.join(home, ".gemini", "antigravity", "conversations"), { recursive: true });
  assert.equal((await run()).check.state, "unavailable");
  const second = path.join(home, ".gemini", "antigravity", "antigravity-oauth-token");
  await writeFile(second, JSON.stringify({ id_token_email: "different@example.com" }));
  assert.equal((await run()).replies.length, 0);
  await writeFile(second, JSON.stringify({ id_token_email: email }));
  assert.equal((await run()).check.state, "matched");
});

test("personal sources are opt-in, independent of family quota, idempotent and retained on rotation", async (t) => {
  const home = await fixtureHome(t);
  const dir = path.join(home, ".gemini", "tmp", "private-project", "chats");
  const file = path.join(dir, "session.json");
  const row = { id: "private-message", type: "gemini", timestamp: "2026-04-20T16:05:00.000Z",
    model: "gemini-2.5-pro", content: "private-prompt", tokens: { input: 100, output: 15, cached: 25, total: 115 } };
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify({ messages: [row] }));
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--no-antigravity");
  fixtureCommand(home, "run", "--verify-install");
  assert.doesNotMatch(JSON.stringify(await requestLog(home)), /Gemini CLI/);
  fixtureCommand(home, "personal", "on");
  fixtureCommand(home, "run", "--verify-install");
  const requests = await requestLog(home, true);
  const entries = requests.find(r => r.url.endsWith("usage-events/reconcile")).body.events;
  assert.deepEqual(entries.map(e => [e.source, e.totalTokens, e.cacheReadTokens]), [["Gemini CLI", 115, 25]]);
  assert.doesNotMatch(JSON.stringify(requests), /private-|antigravity\/events|requestAccountCheck/);
  assert.equal(requests.find(r => r.url.endsWith("heartbeat")).body.antigravityStatus.state, "disabled");
  fixtureCommand(home, "run", "--verify-install");
  assert.ok(!(await requestLog(home)).some(r => r.url.endsWith("usage-events/reconcile")));
  await writeFile(file, JSON.stringify({ messages: [row, { ...row, id: "another" }] }));
  fixtureCommand(home, "run", "--verify-install");
  const updated = (await requestLog(home)).find(r => r.url.endsWith("usage-events/reconcile")).body;
  assert.equal(updated.events.length, 1);
  assert.equal(updated.events[0].totalTokens, 230);
  assert.equal(updated.events[0].eventId, entries[0].eventId);
  assert.equal(updated.manifest.retainHistory, true);
  await rm(file);
  fixtureCommand(home, "run", "--verify-install");
  assert.ok(!(await requestLog(home)).some(r => r.url.endsWith("usage-events/reconcile")));
  fixtureCommand(home, "personal", "off");
  fixtureCommand(home, "pair", "--code", "NEW-CODE", "--personal");
  assert.equal((await fixtureConfig(home)).personalSources, true);
});

test("personal sync distinguishes a pending CLI archive from an upload failure and rechecks without leaking details", { skip: !hasSQLite }, async (t) => {
  const home = await fixtureHome(t);
  const scope = "antigravity-cli";
  const uuid = "10000000-1111-4222-8333-100000000000";
  const empty = await database(home, scope, uuid + ".db", { generationRows: [], stepRows: [] });
  const pb = path.join(path.dirname(empty), uuid + ".pb");
  const old = new Date(Date.now() - 45 * 86_400_000);
  await writeFile(pb, "unknown migration data");
  for (const file of [empty, pb]) await utimes(file, old, old);
  await database(home, scope, "live.db", { generationRows: [[1, generation(usage({ response: "live-count" }),
    { at: new Date().toISOString() })]] });
  fixtureCommand(home, "pair", "--code", "TEST-CODE");
  fixtureCommand(home, "personal", "on");
  await requestLog(home);
  const sync = () => fixtureCommand(home, "run", "--verify-install");
  const status = async () => JSON.parse(await readFile(path.join(home, "output", "status.json"), "utf8"));
  assert.match(sync().stderr, /1 份旧档/);
  const first = await status();
  assert.equal(first.ok, true);
  assert.equal(first.personal.historyComplete, false);
  assert.equal(first.personal.pendingArchives, 1);
  assert.equal(first.personal.tokens.Antigravity, 1020);
  const requests = await requestLog(home);
  assert.equal(requests.some(({ url }) => url.endsWith("/antigravity/events")), false);
  assert.doesNotMatch(JSON.stringify(requests), /pendingArchive|historyComplete|10000000-1111|live-count/);
  await database(home, scope, uuid + ".db.bak", {
    generationRows: [[3, generation(usage({ response: "restored" }), { at: old.toISOString() })]],
  });
  sync();
  const next = await status();
  assert.equal(next.personal.historyComplete, true);
  assert.equal(next.personal.tokens.Antigravity, 2040);
  assert.equal(next.personal.pendingArchives, undefined);
  sync();
  const repeated = await status();
  assert.equal(repeated.personal.tokens.Antigravity, 2040);
  assert.equal(repeated.scannedChanges, 0);
});

test("upgraded family collectors replay authorized history, recover old ACK gaps and resume without duplicating writes", {
  skip: !sqlite,
}, async t => {
  const home = await fixtureHome(t);
  const start = Date.now() - 65 * 86_400_000;
  const at = ms => new Date(start + ms).toISOString();
  const since = at(0);
  const rows = Array.from({ length: 503 }, (_, i) =>
    [i, generation(usage({ response: "old-" + i }), { at: at(i - 1) })]);
  await database(home, "antigravity-cli", "archive.db", { generationRows: rows });
  fixtureCommand(home, "pair", "--code", "TEST-CODE", "--antigravity-only");
  await requestLog(home);
  const run = async (cloud, extra = {}, ledgerSince = since) => {
    fixtureRun(home, ["run", "--once"], { env: {
      AGY_CLOUD: JSON.stringify(cloud), AGY_CHECK: JSON.stringify({ ledgerVersion: 1, ledgerSince }), ...extra,
    } });
    const requests = await requestLog(home);
    const batches = requests.filter(({ body }) => body.events);
    assert.ok(batches.every(({ body }) => body.historySince === ledgerSince && body.events.length <= 100));
    const writes = batches.flatMap(({ body }) => body.events);
    const status = requests.find(({ body }) => body.antigravityStatus).body.antigravityStatus;
    return { status, writes, audits: requests.filter(({ body }) => body.verify).map(({ body }) => body.verify.length) };
  };
  const interrupted = await run([], { AGY_FAIL_BATCH: "2" });
  assert.equal(interrupted.status.state, "upload_failed");
  assert.equal(interrupted.status.accepted, 100);
  const initialIds = interrupted.writes.slice(0, 100).map(e => e.eventId);
  const resumed = await run(initialIds);
  assert.equal(resumed.status.state, "complete");
  assert.deepEqual(resumed.status.ledger, { since, checked: 502, repaired: 0, conflicts: 0 });
  assert.deepEqual(resumed.audits, [500, 400, 2, 2]);
  const cloud = [...initialIds, ...resumed.writes.map(e => e.eventId)];
  assert.equal(new Set(cloud).size, 502);
  assert.equal(cloud.length, 502);
  assert.ok(interrupted.writes.concat(resumed.writes).every(e => e.startedAt >= since));
  assert.ok(interrupted.writes.concat(resumed.writes).some(e => e.startedAt === since));
  const missing = cloud.slice(1);
  assert.equal((await run(missing, { AGY_DROP_WRITES: "1" })).status.state, "upload_failed");
  const repaired = await run(missing);
  assert.equal(repaired.status.ledger.repaired, 1);
  assert.deepEqual(repaired.writes.map(e => e.eventId), [cloud[0]]);
  const replayed = await run(cloud);
  assert.equal(replayed.writes.length, 0);
  assert.deepEqual(replayed.audits, [500, 2]);
  const narrower = await run([], {}, at(501));
  assert.deepEqual(narrower.writes.map(e => e.startedAt), [at(501)]);
  assert.equal(narrower.status.ledger.checked, 1);
  assert.equal((await run([], {}, "invalid")).status.state, "partial");
});
