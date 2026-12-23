import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  antigravityDoctor,
  antigravitySourceSelection,
  antigravitySqliteRuntime,
  listAntigravityT3Profiles,
  readAntigravityUsage,
} from "../src/antigravity.mjs";

const now = new Date("2026-12-09T00:00:00.000Z");
const timestamp = Date.parse("2026-12-08T00:00:00.000Z") / 1000;
const native = await antigravitySqliteRuntime({ nativeOnly: true });
const cli = await antigravitySqliteRuntime({ sqliteOnly: true });
const nodeSQLite = native.mode === "node:sqlite" ? await import("node:sqlite") : null;
const hasSQLite = Boolean(nodeSQLite || cli.executable);
const firstProfile = "a".repeat(64);
const secondProfile = "b".repeat(64);
const emptyProfile = "c".repeat(64);

async function fixtureHome(t) {
  const homeDir = await mkdtemp(path.join(tmpdir(), "lexmet-agy-discovery-"));
  t.after(() => rm(homeDir, { recursive: true, force: true }));
  return homeDir;
}

function standardRoot(homeDir, storage) {
  return path.join(homeDir, ".gemini", storage, "conversations");
}

function t3Root(homeDir, id) {
  return path.join(homeDir, ".t3", "userdata", "providers", "antigravity", id, "antigravity-acp", "conversations");
}

function varint(value) {
  const bytes = [];
  while (value >= 128) {
    bytes.push(value % 128 + 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function field(number, value) {
  if (typeof value === "number") return Buffer.concat([varint(number * 8), varint(value)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes]);
}

function generation(response, input = 100) {
  const usage = Buffer.concat([field(1, 1318), field(2, input), field(3, 25), field(6, 24), field(11, response)]);
  const model = Buffer.concat([
    field(3, 1318),
    field(4, usage),
    field(9, field(4, field(1, timestamp))),
    field(19, "gemini-3.8-flash"),
    field(26, "private-fixture-prompt"),
  ]);
  return field(1, model).toString("hex");
}

async function createDatabase(root, name, sql) {
  await mkdir(root, { recursive: true });
  const file = path.join(root, name);
  if (nodeSQLite) {
    const db = new nodeSQLite.DatabaseSync(file);
    try {
      db.exec(sql);
    } finally {
      db.close();
    }
  } else {
    const result = spawnSync(cli.executable, ["-init", devNull, "-batch", "-bail", file], {
      encoding: "utf8", input: sql,
    });
    assert.equal(result.status, 0, result.stderr);
  }
  return file;
}

function sessionSql(response, input, table = "gen_metadata") {
  return `CREATE TABLE ${table}(IdX INTEGER PRIMARY KEY, DaTa BLOB);
    INSERT INTO ${table} VALUES (1, X'${generation(response, input)}');`;
}

test("empty conversation folders cannot attest to a successful scan", async (t) => {
  const homeDir = await fixtureHome(t);
  await mkdir(standardRoot(homeDir, "antigravity"), { recursive: true });
  await mkdir(standardRoot(homeDir, "antigravity-cli"), { recursive: true });
  const result = await readAntigravityUsage({ homeDir, now });
  assert.deepEqual(result.roots, { desktop: true, cli: true });
  assert.equal(result.state, "no_source");
  assert.equal(result.complete, false);
  assert.equal(result.files, 0);
});

test("an unavailable SQLite runtime is distinct from a missing source", async (t) => {
  const sqliteName = process.platform === "win32" ? "sqlite3.exe" : "sqlite3";
  const adjacentCli = path.join(path.dirname(process.execPath), sqliteName);
  if (await access(adjacentCli).then(() => true, () => false)) {
    t.skip("node and sqlite3 share an installation directory");
    return;
  }
  const homeDir = await fixtureHome(t);
  const root = standardRoot(homeDir, "antigravity");
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, "unverified.sqlite3"), "");
  const parser = new URL("../src/antigravity.mjs", import.meta.url);
  const script = `
    import { readAntigravityUsage } from ${JSON.stringify(parser.href)};
    const { state, complete, files, sqlite } = await readAntigravityUsage({
      homeDir: process.argv[1], sqliteOnly: true,
    });
    console.log(JSON.stringify({ state, complete, files, sqlite }));`;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script, homeDir], {
    encoding: "utf8",
    env: { ...process.env, PATH: homeDir, TOKEN_USAGE_SQLITE_PATH: "" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { state: "sqlite_unavailable", complete: false, files: 1, sqlite: null });
});

test("documented active layouts, mixed-case SQLite extensions and tables share response deduplication", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const ide = standardRoot(homeDir, "antigravity-ide");
  const cliRoot = standardRoot(homeDir, "antigravity-cli");
  const configRoot = path.join(homeDir, ".config", "antigravity", "conversations");
  const acpRoot = standardRoot(homeDir, "antigravity-acp");
  await createDatabase(ide, "fixture-ide.SqlItE", sessionSql("same-response", 100, "GeN_mEtAdAtA"));
  await createDatabase(cliRoot, "fixture-cli.SQLITE3", sessionSql("same-response", 100));
  await createDatabase(configRoot, "fixture-config.DB", sessionSql("only-config", 200));
  await createDatabase(acpRoot, "fixture-acp.Db", sessionSql("only-acp", 300));
  await writeFile(path.join(ide, "fixture-ide.PB"), "legacy mirror");
  await createDatabase(standardRoot(homeDir, "gemini"), "ignored.db", sessionSql("other-product", 9000));

  const result = await readAntigravityUsage({ homeDir, now });
  assert.deepEqual(result.roots, { desktop: true, cli: true });
  assert.equal(result.state, "complete");
  assert.equal(result.complete, true);
  assert.equal(result.supportedFiles, 4);
  assert.equal(result.unsupportedSessions, 0);
  assert.deepEqual(result.events.map(({ totalTokens }) => totalTokens).sort((a, b) => a - b), [125, 225, 325]);
  assert.doesNotMatch(JSON.stringify(result), /same-response|fixture-ide|private-fixture-prompt|only-config/);
  if (cli.executable) {
    const fallback = await readAntigravityUsage({ homeDir, now, sqliteOnly: true });
    assert.equal(fallback.sqlite, "sqlite3");
    assert.equal(fallback.state, "complete");
    assert.deepEqual(fallback.events, result.events);
  }
});

test("legacy-only sessions, unknown tables and backups establish incomplete coverage", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const root = standardRoot(homeDir, "antigravity");
  await mkdir(root, { recursive: true });
  await writeFile(path.join(root, "legacy-dialog.PB"), "private-encrypted-content");
  let result = await readAntigravityUsage({ homeDir, now });
  assert.equal(result.state, "unsupported");
  assert.equal(result.unsupportedSessions, 1);
  assert.deepEqual(result.events, []);

  await createDatabase(root, "unknown.db", "CREATE TABLE other(id INTEGER, body TEXT);");
  result = await readAntigravityUsage({ homeDir, now });
  assert.equal(result.state, "unsupported");
  assert.equal(result.unsupportedFiles, 1);

  await createDatabase(root, "active.db", sessionSql("valid", 100));
  await createDatabase(standardRoot(homeDir, "antigravity-backup"), "backup.db", sessionSql("backup-only", 900));
  result = await readAntigravityUsage({ homeDir, now });
  assert.equal(result.state, "partial");
  assert.equal(result.complete, false);
  assert.equal(result.supportedFiles, 1);
  assert.equal(result.unsupportedFiles, 1);
  assert.equal(result.unsupportedSessions, 2);
  assert.deepEqual(result.events.map(({ totalTokens }) => totalTokens), [125]);
  assert.doesNotMatch(JSON.stringify(result), /legacy-dialog|backup\.db|private-encrypted-content/);
});

test("an empty SQLite store does not establish coverage over a same-name legacy conversation", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const root = standardRoot(homeDir, "antigravity");
  await createDatabase(root, "unfinished-migration.db", "CREATE TABLE gen_metadata(idx INTEGER, data BLOB);");
  await writeFile(path.join(root, "unfinished-migration.pb"), "legacy payload");
  const result = await readAntigravityUsage({ homeDir, now });
  assert.equal(result.state, "partial");
  assert.equal(result.supportedFiles, 1);
  assert.equal(result.unsupportedSessions, 1);
  assert.deepEqual(result.events, []);
});

test("malformed schema and metadata are partial and retain records from independent valid stores", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const root = standardRoot(homeDir, "antigravity-cli");
  await createDatabase(root, "valid.db", sessionSql("valid", 100));
  await createDatabase(root, "bad-schema.sqlite3", "CREATE TABLE steps(idx INTEGER PRIMARY KEY);");
  await createDatabase(root, "bad-protobuf.sqlite", "CREATE TABLE gen_metadata(idx INTEGER, data BLOB);" +
    "INSERT INTO gen_metadata VALUES(1, X'FF');");
  const result = await readAntigravityUsage({ homeDir, now });
  assert.equal(result.state, "partial");
  assert.equal(result.failedFiles, 1);
  assert.equal(result.invalidRows, 1);
  assert.deepEqual(result.events.map(({ totalTokens }) => totalTokens), [125]);
});

test("automatic T3 selection excludes empty profiles and never blends active sources", {
  skip: !hasSQLite,
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const defaultRoot = standardRoot(homeDir, "antigravity-cli");
  await mkdir(defaultRoot, { recursive: true });
  await mkdir(t3Root(homeDir, emptyProfile), { recursive: true });
  await createDatabase(t3Root(homeDir, firstProfile), "one.SqLite", sessionSql("first-t3", 100));

  const auto = await readAntigravityUsage({ homeDir, now });
  assert.equal(auto.state, "complete");
  assert.equal(auto.scope, "t3");
  assert.equal(auto.t3Candidates, 1);
  assert.deepEqual(auto.roots, { t3: true });
  assert.deepEqual(auto.events.map(({ totalTokens }) => totalTokens), [125]);
  assert.deepEqual(await listAntigravityT3Profiles(homeDir), [firstProfile]);

  const defaultOnly = await readAntigravityUsage({ homeDir, now, scope: "default" });
  assert.equal(defaultOnly.state, "no_source");
  assert.equal(defaultOnly.scope, "default");
  assert.equal(defaultOnly.t3Candidates, 0);
  assert.deepEqual(defaultOnly.events, []);

  await createDatabase(defaultRoot, "standard.db", sessionSql("main-cli", 300));
  const mixed = await readAntigravityUsage({ homeDir, now });
  assert.equal(mixed.state, "profile_required");
  assert.equal(mixed.scope, "default");
  assert.deepEqual(mixed.events.map(({ totalTokens }) => totalTokens), [325]);
  assert.deepEqual(await antigravitySourceSelection(homeDir), {
    hasDefault: true, profiles: [firstProfile], required: true,
  });

  const selectedDefault = await readAntigravityUsage({ homeDir, now, scope: "default" });
  assert.equal(selectedDefault.state, "complete");
  assert.equal(selectedDefault.scope, "default");
  assert.equal(selectedDefault.t3Candidates, 0);
  assert.deepEqual(selectedDefault.events, mixed.events);
  const defaultDoctor = await antigravityDoctor(homeDir, undefined, { scope: "default" });
  assert.equal(defaultDoctor.state, "complete");
  assert.equal(defaultDoctor.t3Candidates, 0);
  await assert.rejects(readAntigravityUsage({
    homeDir, now, t3Profile: firstProfile, scope: "default",
  }), /source selection is ambiguous/);

  await rm(path.join(defaultRoot, "standard.db"));
  await createDatabase(t3Root(homeDir, secondProfile), "two.DB", sessionSql("second-t3", 200));
  const ambiguous = await readAntigravityUsage({ homeDir, now });
  assert.equal(ambiguous.state, "profile_required");
  assert.equal(ambiguous.scope, null);
  assert.deepEqual(ambiguous.events, []);
  assert.deepEqual(await listAntigravityT3Profiles(homeDir), [firstProfile, secondProfile]);
  assert.deepEqual(await antigravitySourceSelection(homeDir), {
    hasDefault: false, profiles: [firstProfile, secondProfile], required: true,
  });

  const selected = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(selected.state, "complete");
  assert.deepEqual(selected.roots, { t3: true });
  assert.deepEqual(selected.events.map(({ totalTokens }) => totalTokens), [225]);
  await createDatabase(defaultRoot, "new-default.db", sessionSql("new-main-cli", 400));
  const doctor = await antigravityDoctor(homeDir);
  assert.equal(doctor.state, "profile_required");
  assert.equal(doctor.t3Candidates, 2);
  assert.doesNotMatch(JSON.stringify({ auto, mixed, selected, doctor }), /a{64}|b{64}|one\.SqLite|first-t3|main-cli/);
});

test("an explicitly selected T3 path cannot follow a link into a separate profile", {
  skip: !hasSQLite || process.platform === "win32",
}, async (t) => {
  const homeDir = await fixtureHome(t);
  await createDatabase(t3Root(homeDir, firstProfile), "one.db", sessionSql("other-profile", 500));
  const secondRoot = t3Root(homeDir, secondProfile);
  await mkdir(path.dirname(secondRoot), { recursive: true });
  await symlink(t3Root(homeDir, firstProfile), secondRoot, "dir");
  const selected = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(selected.state, "partial");
  assert.equal(selected.roots.t3, false);
  assert.deepEqual(selected.events, []);
});

test("relocated T3 storage symlinks work when isolated while conversation symlinks stay blocked", {
  skip: !hasSQLite || process.platform === "win32",
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const externalDrive = await mkdtemp(path.join(tmpdir(), "lexmet-external-drive-"));
  t.after(() => rm(externalDrive, { recursive: true, force: true }));

  const externalT3Storage = path.join(externalDrive, "T3-antigravity-acp");
  await createDatabase(path.join(externalT3Storage, "conversations"), "one.db", sessionSql("relocated-t3", 500));
  const profileDir = path.join(homeDir, ".t3", "userdata", "providers", "antigravity", firstProfile);
  await mkdir(profileDir, { recursive: true });
  await symlink(externalT3Storage, path.join(profileDir, "antigravity-acp"), "dir");

  assert.deepEqual(await listAntigravityT3Profiles(homeDir), [firstProfile]);
  const complete = await readAntigravityUsage({ homeDir, now, t3Profile: firstProfile });
  assert.equal(complete.state, "complete");
  assert.equal(complete.roots.t3, true);
  assert.equal(complete.failedFiles, 0);
  assert.deepEqual(complete.events.map(({ totalTokens }) => totalTokens), [525]);

  const outsideDb = await createDatabase(path.join(externalDrive, "other-account"), "sneaky.db", sessionSql("leak", 900));
  await symlink(outsideDb, path.join(externalT3Storage, "conversations", "sneaky.db"));
  const partial = await readAntigravityUsage({ homeDir, now, t3Profile: firstProfile });
  assert.equal(partial.state, "partial");
  assert.equal(partial.failedFiles, 1);
  assert.deepEqual(partial.events.map(({ totalTokens }) => totalTokens), [525]);
});

test("relocated standard and T3 storage symlinks enforce cross-instance isolation and fail closed when unmounted", {
  skip: !hasSQLite || process.platform === "win32",
}, async (t) => {
  const homeDir = await fixtureHome(t);
  const externalDrive = await mkdtemp(path.join(tmpdir(), "lexmet-external-drive-"));
  t.after(() => rm(externalDrive, { recursive: true, force: true }));

  const externalDesktop = path.join(externalDrive, "gemini-antigravity");
  const externalT3 = path.join(externalDrive, "T3-antigravity-acp");
  await createDatabase(path.join(externalDesktop, "conversations"), "desk.db", sessionSql("desk-call", 200));
  await createDatabase(path.join(externalT3, "conversations"), "t3.db", sessionSql("t3-call", 300));

  await mkdir(path.join(homeDir, ".gemini"), { recursive: true });
  await symlink(externalDesktop, path.join(homeDir, ".gemini", "antigravity"), "dir");
  const firstProfileDir = path.join(homeDir, ".t3", "userdata", "providers", "antigravity", firstProfile);
  await mkdir(firstProfileDir, { recursive: true });
  await symlink(externalT3, path.join(firstProfileDir, "antigravity-acp"), "dir");

  const isolatedDesktop = await readAntigravityUsage({ homeDir, now, scope: "default" });
  assert.equal(isolatedDesktop.state, "complete");
  assert.equal(isolatedDesktop.roots.desktop, true);
  assert.deepEqual(isolatedDesktop.events.map(({ totalTokens }) => totalTokens), [225]);

  const isolatedT3 = await readAntigravityUsage({ homeDir, now, t3Profile: firstProfile });
  assert.equal(isolatedT3.state, "complete");
  assert.equal(isolatedT3.roots.t3, true);
  assert.deepEqual(isolatedT3.events.map(({ totalTokens }) => totalTokens), [325]);

  // Another T3 profile symlinking its antigravity-acp to the first T3 profile fails closed.
  const secondProfileDir = path.join(homeDir, ".t3", "userdata", "providers", "antigravity", secondProfile);
  await mkdir(secondProfileDir, { recursive: true });
  await symlink(path.join(firstProfileDir, "antigravity-acp"), path.join(secondProfileDir, "antigravity-acp"), "dir");
  const stolenT3 = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(stolenT3.state, "partial");
  assert.equal(stolenT3.failedFiles, 1);
  assert.deepEqual(stolenT3.events, []);
  await rm(path.join(secondProfileDir, "antigravity-acp"));

  // Sharing the same external target between standard root and T3 profile rejects both.
  await symlink(externalDesktop, path.join(secondProfileDir, "antigravity-acp"), "dir");
  const sharedDesktop = await readAntigravityUsage({ homeDir, now, scope: "default" });
  const sharedT3 = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(sharedDesktop.state, "partial");
  assert.deepEqual(sharedDesktop.events, []);
  assert.equal(sharedT3.state, "partial");
  assert.deepEqual(sharedT3.events, []);
  await rm(path.join(secondProfileDir, "antigravity-acp"));

  // Symlinking storage to a parent/home directory fails closed.
  await createDatabase(path.join(homeDir, "conversations"), "home.db", sessionSql("home-call", 400));
  await symlink(homeDir, path.join(secondProfileDir, "antigravity-acp"), "dir");
  const parentLink = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(parentLink.state, "partial");
  assert.equal(parentLink.failedFiles, 1);
  assert.deepEqual(parentLink.events, []);
  await rm(path.join(secondProfileDir, "antigravity-acp"));

  // Broken/unmounted external drive symlink reports partial rather than no_source.
  await symlink(path.join(externalDrive, "unmounted-target"), path.join(secondProfileDir, "antigravity-acp"), "dir");
  const unmounted = await readAntigravityUsage({ homeDir, now, t3Profile: secondProfile });
  assert.equal(unmounted.state, "partial");
  assert.equal(unmounted.failedFiles, 1);
  assert.deepEqual(unmounted.events, []);
});

test("explicit combined mode excludes desktop, backups and other profiles and de-duplicates mirrors", async t => {
  if (!hasSQLite) return t.skip("SQLite unavailable");
  const homeDir = await fixtureHome(t);
  const profile = t3Root(homeDir, firstProfile);
  const cliRoot = standardRoot(homeDir, "antigravity-cli");
  const options = { homeDir, now, scope: "t3+cli", t3Profile: firstProfile };
  await createDatabase(profile, "first.db", sessionSql("shared"));
  await assert.rejects(readAntigravityUsage(options), /Both Antigravity/);
  await createDatabase(cliRoot, "copy.db", sessionSql("shared"));
  await createDatabase(cliRoot, "second.db", sessionSql("unique"));
  await createDatabase(t3Root(homeDir, secondProfile), "other.db", sessionSql("other"));
  await createDatabase(standardRoot(homeDir, "antigravity"), "desktop.db", sessionSql("desktop"));
  await createDatabase(standardRoot(homeDir, "antigravity-backup"), "backup.db", sessionSql("backup"));
  const scan = await readAntigravityUsage(options);
  assert.deepEqual(scan.sourceFiles, { t3: 1, cli: 2 });
  assert.equal(scan.state, "complete");
  assert.equal(scan.events.length, 2);
  await assert.rejects(readAntigravityUsage({ ...options, t3Profile: null }));
  await symlink(path.join(profile, "first.db"), path.join(cliRoot, "foreign.db"));
  await assert.rejects(readAntigravityUsage(options), /Both Antigravity/);
});
