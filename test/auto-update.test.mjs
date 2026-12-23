import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile, symlink } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { checkForUpdate, setUpdateEnabled, updateEnabled, releaseMessage, verifyRelease } from "../src/auto-update.mjs";

const pair = generateKeyPairSync("ed25519");
const fake = generateKeyPairSync("ed25519");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const name = "token-usage-collector.mjs";
const base = "https://www.lexmet.com/collector/";
const old = Buffer.from('console.log("0.4.9");\n');
const source = Buffer.from('console.log("0.4.10");\n');
function signed(bytes = source, version = "0.4.10", key = pair.privateKey) {
  const m = { version, size: bytes.length, sha256: sha(bytes) };
  m.signature = sign(null, releaseMessage(m), key).toString("base64");
  return m;
}

async function fixture(t) {
  const data = await mkdtemp(path.join(tmpdir(), "lexmet updates "));
  t.after(() => rm(data, { force: true, recursive: true }));
  const dir = path.join(data, "app");
  const file = path.join(dir, name);
  await mkdir(dir);
  await writeFile(file, old);
  await writeFile(file + ".sha256", sha(old) + "  " + name + "\n");
  await writeFile(path.join(data, "config.json"), '{"paired":true}');
  const calls = [];
  const run = (manifest = signed(), bytes = source, response = {}, current = "0.4.9", entry = file) =>
    checkForUpdate(data, entry, current, {
      key: pair.publicKey,
      request: async (url, options) => {
        calls.push(url);
        assert.ok([base + "update.json", base + name].includes(url));
        assert.equal(options.redirect, "error");
        assert.equal(options.credentials, "omit");
        assert.equal(options.headers, undefined);
        assert.equal(options.body, undefined);
        assert.equal(options.method, undefined);
        if (response instanceof Error) throw response;
        const body = url === base + name ? bytes : Buffer.from(JSON.stringify(manifest));
        return { url, body: [body], status: 200, redirected: false, headers: new Map(), ...response };
      },
    });
  const verify = async (body = old) => {
    assert.deepEqual(await readFile(file), body);
    assert.equal(await readFile(file + ".sha256", "utf8"), sha(body) + "  " + name + "\n");
    assert.equal(await readFile(path.join(data, "config.json"), "utf8"), '{"paired":true}');
    assert.equal((await readdir(dir)).some(x => x.startsWith(".update-")), false);
  };
  return { data, file, calls, run, verify };
}

test("upgrade numeric patch, keep backup, do not repeat on next sync", async t => {
  const f = await fixture(t);
  assert.equal(await f.run(), "installed");
  await f.verify(source);
  assert.deepEqual(await readFile(f.file + ".previous"), old);
  assert.equal(await f.run(signed(), source, {}, "0.4.10"), "current");
  assert.deepEqual(f.calls, [base + "update.json", base + name, base + "update.json"]);
});

test("disabled, symlinks and source checkout cannot update or contact network", async t => {
  const f = await fixture(t);
  await setUpdateEnabled(f.data, false);
  assert.equal(await updateEnabled(f.data), false);
  assert.equal(await f.run(), "disabled");
  await setUpdateEnabled(f.data, true);
  assert.equal(await updateEnabled(f.data), true);
  assert.equal(await f.run(undefined, undefined, {}, undefined, f.file + ".other"), "disabled");
  if (process.platform !== "win32") {
    await rm(f.file);
    await symlink(path.join(f.data, "config.json"), f.file);
    assert.equal(await f.run(), "skipped");
  }
  assert.equal(f.calls.length, 0);
});

test("reject unsigned, altered, replayed or redirected manifests before download", async t => {
  const f = await fixture(t);
  const m = signed();
  assert.throws(() => verifyRelease(m, source)); // production key is pinned
  for (const invalid of [null, {}, "truncated", { ...m, version: "0.4.11" }, { ...m, url: base + "other" },
    { ...m, size: 5000000 }, { ...m, sha256: sha(old) }, signed(source, "0.4.10", fake.privateKey)]) {
    await assert.rejects(f.run(invalid));
  }
  for (const response of [{ redirected: true }, { url: base + "fake" }, { status: 302 },
    { body: [Buffer.alloc(4097)] }, new Error("offline")]) await assert.rejects(f.run(m, source, response));
  for (const version of ["0.4.9", "0.3.120"]) assert.equal(await f.run(signed(source, version)), "current");
  assert.ok(f.calls.every(url => url === base + "update.json"));
  await f.verify();
});

test("truncated, oversized, corrupted, invalid or incompatible releases keep working code", async t => {
  const f = await fixture(t);
  for (const blob of [source.subarray(0, 3), Buffer.alloc(512), Buffer.alloc(source.length)]) {
    await assert.rejects(f.run(signed(), blob));
  }
  for (const blob of [Buffer.from("function {"), Buffer.from("throw Error()"), old]) {
    await assert.rejects(f.run(signed(blob), blob));
  }
  await f.verify();
  assert.equal(await f.run(), "installed");
  await f.verify(source);
});
