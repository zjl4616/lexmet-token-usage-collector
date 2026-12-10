import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import {
  stableNodeExecutable,
  windowsHiddenLauncherScript,
  windowsTaskCommand,
} from "../src/token-usage-collector.mjs";

const unixInstaller = new URL("../install/install.sh", import.meta.url);
const collectorSource = new URL("../src/token-usage-collector.mjs", import.meta.url);

test("macOS and Linux installer stages and verifies the collector before invoking repair", async () => {
  const script = await readFile(
    unixInstaller,
    "utf8",
  );
  const source = await readFile(collectorSource, "utf8");

  assert.match(source, /path\.join\(HOME_DIR, "\.local", "bin", "token-usage"\)/);
  assert.match(source, /await chmod\(command, 0o755\)/);
  assert.match(script, /COLLECTOR_SHA256="__COLLECTOR_SHA256__"/);
  assert.match(script, /PUBLISHED_EXPECTED.*COLLECTOR_SHA256/);
  assert.doesNotMatch(script, /--endpoint|nodejs\.org|curl\s+-[^ \n]*L/);
  assert.match(script, /curl --disable/);
  assert.match(script, /--proto '=https'/);
  assert.match(script, /--max-redirs 0/);
  assert.match(script, /--repair-antigravity/);
  assert.match(script, /--no-antigravity/);
  assert.match(script, /--antigravity-t3-profile/);
  assert.match(script, /resolve-runtime --antigravity/);
  assert.match(script, /"\$STAGED_COLLECTOR" "\$@" --check\nfi\nmv/);
});

test("Windows installer stages and verifies repair and uses the selected runtime for the command shim", async () => {
  const installer = await readFile(
    new URL("../install/install.ps1", import.meta.url),
  );
  const script = installer.toString("utf8");
  const source = await readFile(collectorSource, "utf8");

  assert.equal(
    installer.some((byte) => byte > 0x7f),
    false,
    "Windows PowerShell 5.1 requires an ASCII-only installer unless UTF-8 BOM is present",
  );
  assert.match(source, /token-usage\.cmd/);
  assert.match(source, /%~dp0node-path/);
  assert.match(source, /chcp 65001/);
  assert.match(source, /%\*/);
  assert.match(script, /\$CollectorSha256 = "__COLLECTOR_SHA256__"/);
  assert.match(script, /\$PublishedExpected -ne \$CollectorSha256/);
  assert.doesNotMatch(script, /Endpoint|nodejs\.org|Invoke-WebRequest/);
  assert.match(script, /\$Handler\.AllowAutoRedirect = \$false/);
  assert.match(script, /\[switch\]\$RepairAntigravity/);
  assert.match(script, /\[switch\]\$NoAntigravity/);
  assert.match(script, /\[string\]\$AntigravityT3Profile/);
  assert.match(script, /\[System\.IO\.File\]::Replace\(\$Source, \$Target/);
  assert.match(script, /& \$NodeBin \$StagedCollector @ActionArgs "--check"/);
  assert.match(script, /& \$NodeBin \$Collector @ActionArgs/);
});

async function unixFixture(t) {
  const home = await mkdtemp(path.join(tmpdir(), "collector-installer-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const payload = path.join(home, "fixture-collector.mjs");
  const contents = `
    import { appendFileSync } from "node:fs";
    const args = process.argv.slice(2);
    appendFileSync(process.env.INSTALL_FIXTURE_LOG, JSON.stringify(args) + "\\n");
    if (args[0] === "resolve-runtime") console.log(process.execPath);
  `;
  const hash = createHash("sha256").update(contents).digest("hex");
  const script = (await readFile(unixInstaller, "utf8")).replaceAll("__COLLECTOR_SHA256__", hash);
  const bin = path.join(home, "bin");
  const trace = path.join(home, "invocations.jsonl");
  const collector = path.join(home, ".token-usage", "app", "token-usage-collector.mjs");
  await mkdir(bin);
  await mkdir(path.dirname(collector), { recursive: true });
  await symlink(process.execPath, path.join(bin, "node"));
  await writeFile(collector, "previous verified release");
  await writeFile(payload, contents);
  await writeFile(path.join(bin, "curl"), `#!/bin/sh
while [ "$#" -gt 0 ]; do
  case "$1" in
    --output) output="$2"; shift ;;
    https://*) url="$1" ;;
  esac
  shift
done
case "$url" in
  *.sha256) printf '%s\\n' "$INSTALL_FIXTURE_HASH" > "$output" ;;
  *.mjs) cp "$INSTALL_FIXTURE_PAYLOAD" "$output" ;;
  *) exit 1 ;;
esac
printf '200'
`, { mode: 0o755 });
  const env = {
    ...process.env,
    HOME: home,
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    TOKEN_USAGE_DATA_DIR: path.join(home, ".token-usage"),
    INSTALL_FIXTURE_HASH: hash,
    INSTALL_FIXTURE_LOG: trace,
    INSTALL_FIXTURE_PAYLOAD: payload,
  };
  const repair = () => spawnSync("sh", [
    "-s", "--", "--repair-antigravity", "--antigravity-t3-profile", "default",
    "--antigravity-since", "2026-12-04T20:03:37+08:00",
  ], { input: script, encoding: "utf8", timeout: 5000, env });
  return { repair, payload, trace, collector, contents };
}

test("portable installer invokes verified local repair with no pairing code", { skip: process.platform === "win32" }, async (t) => {
  const fixture = await unixFixture(t);
  const result = fixture.repair();
  assert.equal(result.status, 0, result.stderr);
  const commands = (await readFile(fixture.trace, "utf8")).trim().split("\n").map(JSON.parse);
  const flags = ["repair-antigravity", "--antigravity-t3-profile", "default", "--antigravity-since", "2026-12-04T20:03:37+08:00"];
  assert.deepEqual(commands, [["resolve-runtime", "--antigravity"], [...flags, "--check"], flags]);
  assert.equal(await readFile(fixture.collector, "utf8"), fixture.contents);
  assert.ok((await readdir(path.dirname(fixture.collector))).every((name) => !name.startsWith(".install")));
});

test("a corrupt download leaves the existing collector intact", { skip: process.platform === "win32" }, async (t) => {
  const fixture = await unixFixture(t);
  await writeFile(fixture.payload, "unexpected downloaded bytes");
  const result = fixture.repair();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Collector checksum verification failed/);
  assert.equal(await readFile(fixture.collector, "utf8"), "previous verified release");
  await assert.rejects(readFile(fixture.trace), { code: "ENOENT" });
});

test("prepared web installers pin the current collector digest", async () => {
  const collector = await readFile(
    new URL("../release/token-usage-collector.mjs", import.meta.url),
  );
  const collectorDigest = createHash("sha256")
    .update(collector)
    .digest("hex");
  const publishedDigest = (await readFile(new URL("../release/token-usage-collector.mjs.sha256", import.meta.url), "utf8")).trim().split(/\s+/)[0];
  assert.equal(publishedDigest, collectorDigest);

  for (const fileName of ["install.sh", "install.ps1"]) {
    const template = await readFile(
      new URL(`../install/${fileName}`, import.meta.url),
      "utf8",
    );
    const prepared = await readFile(
      new URL(`../release/${fileName}`, import.meta.url),
      "utf8",
    );

    if (fileName === "install.ps1") {
      assert.equal(
        Buffer.from(prepared, "utf8").some((byte) => byte > 0x7f),
        false,
        "published Windows installer must remain ASCII-only",
      );
    }
    assert.equal(
      prepared,
      template.replaceAll("__COLLECTOR_SHA256__", collectorDigest),
    );
    assert.doesNotMatch(prepared, /__COLLECTOR_SHA256__/);
    assert.match(prepared, new RegExp(collectorDigest));
  }
});

test("collector enforces fixed network targets and path-minimized state", async () => {
  const source = await readFile(
    new URL("../src/token-usage-collector.mjs", import.meta.url),
    "utf8",
  );

  assert.match(
    source,
    /https:\/\/api\.lexmet\.com\/api\/token\/v1\/devices\/pair/,
  );
  assert.match(
    source,
    /https:\/\/api\.lexmet\.com\/api\/token\/v1\/devices\/heartbeat/,
  );
  assert.match(
    source,
    /https:\/\/api\.lexmet\.com\/api\/token\/v1\/usage-events\/batch/,
  );
  assert.match(
    source,
    /https:\/\/api\.lexmet\.com\/api\/token\/v1\/usage-events\/reconcile/,
  );
  assert.match(source, /redirect: "error"/);
  assert.match(source, /async function sendHeartbeat/);
  assert.doesNotMatch(source, /--endpoint|config\.endpoint|JSON\.parse\(line\)/);
  assert.match(source, /stateFileKey\(source\.id, source\.root, filePath\)/);
  assert.doesNotMatch(source, /nextFiles\[filePath\]/);
});

test("stableNodeExecutable prefers stable Homebrew symlinks over versioned Cellar paths", () => {
  const cellar = "/opt/homebrew/Cellar/node/26.0.0/bin/node";
  const binLink = "/opt/homebrew/bin/node";
  const optLink = "/opt/homebrew/opt/node/bin/node";
  const resolveMap = new Map([
    [cellar, cellar],
    [binLink, cellar],
    [optLink, cellar],
    ["/usr/local/Cellar/node@22/22.15.0/bin/node", "/usr/local/Cellar/node@22/22.15.0/bin/node"],
    ["/usr/local/opt/node@22/bin/node", "/usr/local/Cellar/node@22/22.15.0/bin/node"],
    ["/usr/bin/node", "/usr/bin/node"],
  ]);
  const opts = {
    platformName: "darwin",
    pathExists: (p) => resolveMap.has(p),
    resolveRealPath: (p) => resolveMap.get(p),
  };
  assert.equal(stableNodeExecutable(cellar, opts), binLink);
  assert.equal(
    stableNodeExecutable("/usr/local/Cellar/node@22/22.15.0/bin/node", opts),
    "/usr/local/opt/node@22/bin/node",
  );
  assert.equal(stableNodeExecutable("/usr/bin/node", opts), "/usr/bin/node");
  assert.equal(
    stableNodeExecutable(cellar, { ...opts, platformName: "win32" }),
    cellar,
  );
});

test("Windows scheduled task launches run.cmd silently via JScript wscript wrapper", async () => {
  const launcher = windowsHiddenLauncherScript();
  assert.equal(
    Buffer.from(launcher, "utf8").some((byte) => byte > 0x7f),
    false,
    "Windows WSH JScript launcher must remain ASCII-only",
  );
  assert.doesNotMatch(launcher, /vbscript/i);

  const scriptFullName =
    "C:\\Users\\测试 用户\\AppData%1\\Local\\TokenUsage\\run-hidden.js";
  const expectedDir =
    "C:\\Users\\测试 用户\\AppData%1\\Local\\TokenUsage";
  const runCalls = [];
  let quitCode = null;
  const shell = {
    CurrentDirectory: "",
    Run(command, windowStyle, waitOnReturn) {
      runCalls.push({ command, windowStyle, waitOnReturn });
      return 42;
    },
  };
  const fso = {
    GetParentFolderName(fullPath) {
      assert.equal(fullPath, scriptFullName);
      return expectedDir;
    },
  };

  vm.runInNewContext(launcher, {
    ActiveXObject: function ActiveXObject(progId) {
      if (progId === "Scripting.FileSystemObject") return fso;
      if (progId === "WScript.Shell") return shell;
      throw new Error(`Unexpected ActiveXObject: ${progId}`);
    },
    WScript: {
      ScriptFullName: scriptFullName,
      Quit(code) {
        quitCode = code;
      },
    },
  });

  assert.equal(shell.CurrentDirectory, expectedDir);
  assert.deepEqual(runCalls, [
    {
      command: 'cmd.exe /d /v:off /c ".\\run.cmd"',
      windowStyle: 0,
      waitOnReturn: true,
    },
  ]);
  assert.equal(quitCode, 42);

  const launcherPath =
    "C:\\Users\\测试 用户\\AppData\\Local\\TokenUsage\\run-hidden.js";
  const taskCommand = windowsTaskCommand(launcherPath);
  assert.equal(
    taskCommand,
    `wscript.exe //B //NoLogo //E:JScript "${launcherPath}"`,
  );
  assert.equal(taskCommand.startsWith("cmd.exe"), false);

  const source = await readFile(collectorSource, "utf8");
  assert.match(source, /launcher:\s*path\.join\(DATA_DIR,\s*"run-hidden\.js"\)/);
  assert.match(source, /await writeFile\(paths\.launcher,\s*windowsHiddenLauncherScript\(\),\s*"ascii"\)/);
  assert.match(source, /const taskCommand = windowsTaskCommand\(paths\.launcher\)/);
  assert.match(source, /await rm\(paths\.launcher,\s*\{\s*force:\s*true\s*\}\)/);
});

test("background service installs with a 1-hour cadence on macOS, Linux, and Windows", async () => {
  const source = await readFile(collectorSource, "utf8");
  assert.match(source, /<key>StartInterval<\/key><integer>3600<\/integer>/);
  assert.match(source, /Description=Run Token Usage Collector every 1 hour/);
  assert.match(source, /OnUnitActiveSec=1h/);
  assert.match(source, /"\/SC",\s*"HOURLY",\s*"\/MO",\s*"1"/);
  assert.match(source, /The collector runs every 1 hour\./);
});
