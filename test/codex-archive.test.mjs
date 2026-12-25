import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
  buildDailyUsageEvents,
  parseCodexFile,
} from "../src/token-usage-collector.mjs";

const hasZstd = typeof zlib.zstdCompressSync === "function";
const collector = fileURLToPath(new URL("../src/token-usage-collector.mjs", import.meta.url));
const date = "2026-12-24T02:00:00.000Z";
const later = "2026-12-24T03:00:00.000Z";

async function fixtureHome(t) {
  const home = await mkdtemp(path.join(tmpdir(), "token-codex-archive-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  return home;
}

function lines(...records) {
  return records.map((record) => JSON.stringify(record) + "\n").join("");
}

function metadata(id, timestamp = date, forkedFromId) {
  return {
    timestamp,
    type: "session_meta",
    payload: {
      id,
      timestamp,
      model_provider: "openai",
      forked_from_id: forkedFromId,
    },
  };
}

function context(timestamp = date) {
  return { timestamp, type: "turn_context", payload: { model: "gpt-5.6-sol" } };
}

function tokenCount(timestamp, total, last = total) {
  return {
    timestamp,
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        total_token_usage: { input_tokens: total - 10, output_tokens: 10, total_tokens: total },
        last_token_usage: { input_tokens: last - 10, output_tokens: 10, total_tokens: last },
      },
    },
  };
}

function compress(content) {
  return zlib.zstdCompressSync(Buffer.from(content), {
    params: {
      [zlib.constants.ZSTD_c_checksumFlag]: 1,
      [zlib.constants.ZSTD_c_contentSizeFlag]: 0,
    },
  });
}

test("Codex parses multi-frame archives and projects large logs without conversation fields", { skip: !hasZstd }, async (t) => {
  const home = await fixtureHome(t);
  const archive = path.join(home, "rollout.jsonl.zst");
  const privateText = "合成无关正文";
  const utf8 = Buffer.from(privateText[0]);
  const content = Buffer.from(
    lines(metadata("archived"), context()) +
    lines({
      timestamp: date,
      type: "compacted",
      payload: { text: privateText + "x".repeat(8 * 1024 * 1024) },
    }) +
    lines(...Array.from({ length: 9 }, () => ({
      timestamp: date,
      type: "response_item",
      payload: { text: "x".repeat(900_000) },
    }))) +
    lines(tokenCount(date, 200)),
  );
  // A UTF-8 character and the same JSON line span the frame boundary.
  const splitAt = content.indexOf(utf8) + 1;
  const skippableFrame = Buffer.from([0x50, 0x2a, 0x4d, 0x18, 0x01, 0, 0, 0, 0xff]);
  await writeFile(archive, Buffer.concat([
    compress(content.subarray(0, splitAt)),
    skippableFrame,
    compress(content.subarray(splitAt)),
  ]));

  const parsed = await parseCodexFile(archive);
  assert.equal(parsed.eventId, "archived");
  assert.equal(parsed.totalTokens, 200);
  assert.doesNotMatch(JSON.stringify(parsed), /合成无关正文/);
  assert.equal((await buildDailyUsageEvents({ codexFiles: [archive] }))[0].totalTokens, 200);
});

test("Codex deduplicates compressed and plain rollouts and matches compressed parents for fork replay", { skip: !hasZstd }, async (t) => {
  const home = await fixtureHome(t);
  const parent = path.join(home, "parent.jsonl.zst");
  const sameSession = path.join(home, "plain-copy.jsonl");
  const child = path.join(home, "child.jsonl");
  const replay = tokenCount(date, 200);
  const first = lines(metadata("parent"), context(), replay);
  await writeFile(parent, compress(first + lines(tokenCount(date, 500, 300))));
  await writeFile(sameSession, first);
  await writeFile(child, lines(
    metadata("child", later, "parent"),
    context(later),
    replay,
    tokenCount(date, 500, 300),
    tokenCount(later, 570, 70),
  ));

  const events = await buildDailyUsageEvents({ codexFiles: [sameSession, child, parent] });
  assert.deepEqual(events.map((event) => event.totalTokens).sort((left, right) => left - right), [70, 500]);

  // A rollout without session_meta still has the same fallback identity in both formats.
  const unlabelled = path.join(home, "unlabelled.jsonl");
  const unlabelledArchive = unlabelled + ".zst";
  const body = lines(context(), tokenCount(date, 300));
  await writeFile(unlabelled, body);
  await writeFile(unlabelledArchive, compress(body));
  assert.equal((await parseCodexFile(unlabelledArchive)).eventId, "unlabelled");
  const deduped = await buildDailyUsageEvents({ codexFiles: [unlabelled, unlabelledArchive] });
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].totalTokens, 300);
});

const transport = `
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
const [filename, command] = process.argv.slice(1);
process.argv = [process.argv[0], filename, command];
if (process.env.FAKE_NO_ZSTD === "1") delete zlib.createZstdDecompress;
if (process.env.FAKE_READDIR_FAILURE) {
  const readdir = fsPromises.readdir;
  fsPromises.readdir = (directory, ...args) => {
    if (directory === process.env.FAKE_READDIR_FAILURE) {
      throw Object.assign(new Error("fixture directory read failed"), { code: "EACCES" });
    }
    return readdir(directory, ...args);
  };
  syncBuiltinESMExports();
}
globalThis.fetch = async (url, request) => {
  if (command === "preview") throw new Error("Preview attempted a network connection");
  const { events, manifest } = JSON.parse(request.body);
  if (url.endsWith("/devices/heartbeat")) return Response.json({ ok: true, data: {} });
  if (url.endsWith("/usage-events/reconcile")) {
    fs.appendFileSync(process.env.FAKE_RECONCILE_LOG, JSON.stringify(events) + "\\n");
    return Response.json({ ok: true, data: { accepted: events.length, manifestHash: manifest.sha256, verifiedTokens: events.reduce((n,e)=>n+e.totalTokens,0) } });
  }
  throw new Error("Unexpected fixture URL");
};
await import(pathToFileURL(filename).href);
`;

async function syncFixture(t) {
  const home = await fixtureHome(t);
  const active = path.join(home, ".codex", "sessions", "2026", "12", "24");
  const archived = path.join(home, ".codex", "archived_sessions");
  const output = path.join(home, "output");
  const reconciles = path.join(home, "reconciles.jsonl");
  await Promise.all([mkdir(active, { recursive: true }), mkdir(archived, { recursive: true }), mkdir(output)]);
  await writeFile(path.join(output, "config.json"), JSON.stringify({ deviceToken: "fixture-token" }));
  return {
    active,
    archived,
    output,
    state: () => readFile(path.join(output, "state.json"), "utf8"),
    status: async () => JSON.parse(await readFile(path.join(output, "status.json"), "utf8")),
    reconciles: async () => (await readFile(reconciles, "utf8")).trim().split("\n").map((entry) => JSON.parse(entry)),
    run(command = "upload", { status = 0, env = {} } = {}) {
      const result = spawnSync(process.execPath, ["--input-type=module", "-e", transport, collector, command], {
        encoding: "utf8",
        timeout: 20_000,
        env: {
          ...process.env,
          TOKEN_USAGE_HOME: home,
          TOKEN_USAGE_DATA_DIR: output,
          FAKE_RECONCILE_LOG: reconciles,
          ...env,
        },
      });
      assert.ifError(result.error);
      assert.equal(result.status, status, result.stderr + result.stdout);
      return result;
    },
  };
}

test("regular sync discovers compressed files in both roots and uses the file signature cache", { skip: !hasZstd }, async (t) => {
  const fixture = await syncFixture(t);
  const source = path.join(fixture.active, "old.jsonl");
  const old = lines(metadata("old"), context(), tokenCount(date, 200));
  await writeFile(source, old);
  fixture.run();
  const before = (await fixture.reconciles())[0][0];

  await writeFile(path.join(fixture.archived, "old.jsonl.zst"), compress(old));
  await rm(source);
  await writeFile(path.join(fixture.active, "new.jsonl.zst"), compress(lines(
    metadata("new"), context(), tokenCount(date, 300),
  )));
  const preview = fixture.run("preview");
  assert.match(preview.stdout, /Codex 压缩分卷：2/);
  assert.match(preview.stdout, /Codex：500/);
  assert.equal((await fixture.reconciles()).length, 1);

  fixture.run();
  const reconciles = await fixture.reconciles();
  assert.equal(reconciles.length, 2);
  assert.equal(reconciles[1].length, 2);
  assert.deepEqual(reconciles[1].find(({ eventId }) => eventId === before.eventId), before);
  assert.doesNotMatch(await fixture.state(), /old\.jsonl|new\.jsonl|fixture-token/);
  fixture.run();
  assert.equal((await fixture.reconciles()).length, 2);
});

test("regular sync preserves its last acknowledged state when archive discovery is incomplete or Zstandard is unavailable", async (t) => {
  const fixture = await syncFixture(t);
  const source = path.join(fixture.active, "old.jsonl");
  await writeFile(source, lines(metadata("old"), context(), tokenCount(date, 200)));
  fixture.run();
  const acknowledged = await fixture.state();
  await rm(source);

  fixture.run("upload", { status: 1 });
  assert.match((await fixture.status()).usageError, /未找到上次同步的 Codex 日志/);
  assert.equal(await fixture.state(), acknowledged);

  await writeFile(path.join(fixture.archived, "old.jsonl.zst"), "archive contents will not be read");
  fixture.run("upload", { status: 1, env: { FAKE_NO_ZSTD: "1" } });
  assert.match((await fixture.status()).usageError, /不支持读取 Codex .jsonl.zst/);
  assert.equal(await fixture.state(), acknowledged);

  fixture.run("upload", { status: 1, env: { FAKE_READDIR_FAILURE: fixture.archived } });
  assert.match((await fixture.status()).usageError, /扫描日志目录.*EACCES/);
  assert.equal(await fixture.state(), acknowledged);
  assert.equal((await fixture.reconciles()).length, 1);
});

test("regular sync blocks truncated frames, bad checksums, and incomplete archive records until repaired", { skip: !hasZstd }, async (t) => {
  const fixture = await syncFixture(t);
  const source = path.join(fixture.active, "old.jsonl");
  const body = lines(metadata("old"), context(), tokenCount(date, 200));
  await writeFile(source, body);
  fixture.run();
  const acknowledged = await fixture.state();
  await rm(source);

  const archive = path.join(fixture.archived, "old.jsonl.zst");
  const good = compress(body);
  const badChecksum = Buffer.from(good);
  badChecksum[badChecksum.length - 1] ^= 1;
  for (const [data, error] of [
    [good.subarray(0, good.length - 1), /压缩帧不完整/],
    [badChecksum, /checksum_wrong/],
    [compress(body + '{"timestamp":"2026-12-24"'), /JSONL 记录不完整/],
  ]) {
    await writeFile(archive, data);
    fixture.run("upload", { status: 1 });
    assert.match((await fixture.status()).usageError, error);
    assert.equal(await fixture.state(), acknowledged);
    assert.equal((await fixture.reconciles()).length, 1);
  }

  await writeFile(archive, good);
  fixture.run();
  assert.equal((await fixture.reconciles()).length, 2);
  assert.equal((await fixture.status()).ok, true);
});
