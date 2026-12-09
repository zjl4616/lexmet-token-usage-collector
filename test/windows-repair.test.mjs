import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const assets = new URL("../release/", import.meta.url);

test("Windows repair download pins the delivered collector and preflights before replacement", async (t) => {
  const bundle = await readFile(new URL("token-usage-collector.mjs", assets));
  const hash = createHash("sha256").update(bundle).digest("hex");
  const cmd = await readFile(new URL("repair-antigravity.cmd", assets), "utf8");
  const template = await readFile(new URL("../install/repair-antigravity.cmd", import.meta.url), "utf8");
  assert.equal(cmd, template.replace("__COLLECTOR_SHA256__", hash).replace(/\r?\n/g, "\r\n"));
  assert.match(cmd, /^[\x00-\x7f]+$/);
  assert.doesNotMatch(cmd, /\b(?:powershell|pwsh|iex|executionpolicy|--location)\b/i);
  assert.match(cmd, /curl\.exe -q --fail.*--proto "=https".*"https:\/\/www\.lexmet\.com\/collector\/token-usage-collector\.mjs"/);
  const steps = ["createHash('sha256')", "resolve-runtime --antigravity", "repair-antigravity --check", "renameSync", '"%LEXMET_STABLE%" repair-antigravity', "if not defined LEXMET_NO_PAUSE pause", "exit /b 0"];
  let previous = -1;
  for (const step of steps) {
    const index = cmd.indexOf(step);
    assert.ok(index > previous, step);
    previous = index;
  }
  const code = [...cmd.matchAll(/^.*? -e "([^"\r\n]+)"/gm)].map((match) => match[1]);
  assert.equal(code.length, 2);
  const dir = await mkdtemp(path.join(tmpdir(), "lexmet windows repair-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const stable = path.join(dir, "token-usage-collector.mjs");
  const staged = path.join(dir, "downloaded.mjs");
  await writeFile(stable, "previous");
  await writeFile(staged, "incomplete download");
  assert.notEqual(spawnSync(process.execPath, ["-e", code[0], staged, hash]).status, 0);
  assert.equal(await readFile(stable, "utf8"), "previous");
  await writeFile(staged, bundle);
  execFileSync(process.execPath, ["-e", code[0], staged, hash]);
  execFileSync(process.execPath, ["-e", code[1], staged, stable, hash]);
  assert.deepEqual(await readFile(stable), bundle);
  assert.equal(await readFile(stable + ".before-repair", "utf8"), "previous");
  assert.equal(await readFile(stable + ".sha256", "utf8"), hash + "  token-usage-collector.mjs\n");
});
