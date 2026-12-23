import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { readAntigravityQuota } from "../src/antigravity.mjs";

const profile = "a".repeat(64);
const regular = "antigravity-oauth-token";
const unified = `${regular}-unified`;
const marker = `${unified}-session`;
const response = JSON.stringify({
  status: "SUCCESS",
  command: { name: "usage", data: { groups: [
    { name: "Gemini Models", buckets: [{ window: "7d", remaining_fraction: 0.5 }] },
  ] } },
});

function fixture(t, { files = [], legacy = false, login, failure = false } = {}) {
  const home = fs.mkdtempSync(path.join(tmpdir(), "lexmet-quota-test-"));
  const root = path.join(home, ".t3", "userdata", "providers", "antigravity", profile);
  const source = legacy ? path.join(root, "usage-home", ".gemini", "antigravity-cli")
    : path.join(root, "antigravity-acp");
  const bin = path.join(home, ".local", "bin");
  const prior = process.env.AGY_UNIFIED_LOGIN;
  const setLogin = (value) => {
    if (value === undefined) delete process.env.AGY_UNIFIED_LOGIN;
    else process.env.AGY_UNIFIED_LOGIN = value;
  };
  t.after(() => {
    setLogin(prior);
    t.mock.restoreAll();
    syncBuiltinESMExports();
    fs.rmSync(home, { recursive: true, force: true });
  });
  setLogin(login);
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, process.platform === "win32" ? "agy.exe" : "agy"), "", { mode: 0o700 });
  fs.mkdirSync(source, { recursive: true });
  for (const file of files) fs.writeFileSync(path.join(source, file), file === marker ? "marker" : "");
  const probes = [];
  t.mock.method(childProcess, "execFile", (_file, args, { cwd, env }, done) => {
    probes.push(cwd);
    assert.deepEqual(args, ["--log-file", devNull, "usage", "--json"]);
    assert.equal(env.HOME, cwd);
    assert.equal(env.USERPROFILE, cwd);
    assert.equal(env.AGY_ACP_FORCE_FILE_STORAGE, "1");
    assert.equal(env.AGY_CLI_DISABLE_AUTO_UPDATE, "true");
    assert.equal(path.dirname(cwd), path.normalize(tmpdir()));
    const cli = path.join(cwd, ".gemini", "antigravity-cli");
    const expected = files.includes(marker) && login !== "off" ? [unified, marker] : [regular];
    assert.deepEqual(fs.readdirSync(cli).sort(), expected);
    if (expected.includes(marker)) assert.equal(fs.statSync(path.join(cli, marker)).size, 0);
    if (process.platform !== "win32") {
      for (const dir of [cwd, path.dirname(cli), cli]) assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
      for (const name of expected) assert.equal(fs.statSync(path.join(cli, name)).mode & 0o777, 0o600);
    }
    setImmediate(() => done(failure || !fs.existsSync(cli) ? new Error("probe failed") : null, response));
    return { stdin: { end() {} } };
  });
  syncBuiltinESMExports();
  return { probe: () => readAntigravityQuota(home, profile), probes, source };
}

for (const [name, options] of [
  ["regular ACP login", { files: [regular, unified] }],
  ["unified session by default", { files: [regular, unified, marker] }],
  ["explicitly disabled unified login", { files: [regular, unified, marker], login: "off" }],
  ["legacy usage-home fallback", { files: [regular], legacy: true }],
]) {
  test(`isolates and removes temporary home for ${name}`, async (t) => {
    const { probe, probes, source } = fixture(t, options);
    assert.equal((await probe())?.windows[0].remainingFraction, 0.5);
    assert.equal(probes.length, 1);
    assert.equal(fs.existsSync(probes[0]), false);
    assert.deepEqual(fs.readdirSync(source).sort(), options.files);
  });
}

test("incomplete unified session never falls back to another login", async (t) => {
  const { probe, probes } = fixture(t, { files: [regular, marker] });
  assert.equal(await probe(), null);
  assert.equal(probes.length, 0);
});

test("failed CLI removes the temporary home", async (t) => {
  const { probe, probes } = fixture(t, { files: [regular], failure: true });
  assert.equal(await probe(), null);
  assert.equal(probes.length, 1);
  assert.equal(fs.existsSync(probes[0]), false);
});

test("setup failure after copy removes the temporary home before CLI launch", async (t) => {
  const { probe, probes } = fixture(t, { files: [regular] });
  const chmod = fs.chmodSync;
  let temporary;
  t.mock.method(fs, "chmodSync", (file, mode) => {
    if (mode === 0o700) {
      temporary = file;
      return chmod(file, mode);
    }
    assert.ok(fs.existsSync(file));
    throw new Error("simulated chmod failure");
  });
  syncBuiltinESMExports();
  await assert.rejects(probe(), /simulated chmod failure/);
  assert.equal(probes.length, 0);
  assert.ok(temporary);
  assert.equal(fs.existsSync(temporary), false);
});

test("combined account check rejects a changed login, a second credential or a different keyring", async t => {
  const { verifyCombinedLogin } = await import("../src/antigravity.mjs");
  const { createHash } = await import("node:crypto");
  const { source } = fixture(t, { files: [regular] });
  const home = fs.realpathSync(path.resolve(source, "../../../../../.."));
  const cli = path.join(home, ".gemini", "antigravity-cli");
  fs.mkdirSync(cli, { recursive: true });
  fs.writeFileSync(path.join(home, ".gemini", "antigravity-unified-session"), "");
  const record = JSON.stringify({ id_token_email: "fixture-owner" });
  fs.writeFileSync(path.join(source, regular), record);
  let reply = record;
  t.mock.method(childProcess, "spawnSync", () => ({ status: 0, stdout: Buffer.from(reply) }));
  syncBuiltinESMExports();
  const digest = createHash("sha256").update("fixture-owner").digest("hex");
  const check = () => verifyCombinedLogin(home, profile, digest);
  await check();
  reply = JSON.stringify({ id_token_email: "changed" });
  await assert.rejects(check, /Upload blocked/);
  reply = record;
  fs.writeFileSync(path.join(cli, regular), record);
  await assert.rejects(check, /Upload blocked/);
  fs.unlinkSync(path.join(cli, regular));
  fs.writeFileSync(path.join(source, regular), "{}");
  await assert.rejects(check, /Upload blocked/);
});
