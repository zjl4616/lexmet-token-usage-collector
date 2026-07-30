import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("macOS and Linux installer creates a management command", async () => {
  const script = await readFile(
    new URL("../install/install.sh", import.meta.url),
    "utf8",
  );

  assert.match(script, /CLI_DIR="\$\{HOME\}\/\.local\/bin"/);
  assert.match(script, /exec "\$NODE_BIN" "\$COLLECTOR" "\\\$@"/);
  assert.match(script, /chmod 0755 "\$CLI"/);
  assert.match(script, /COLLECTOR_SHA256="__COLLECTOR_SHA256__"/);
  assert.match(script, /PUBLISHED_EXPECTED.*COLLECTOR_SHA256/);
  assert.doesNotMatch(script, /--endpoint|nodejs\.org|curl\s+-[^ \n]*L/);
  assert.match(script, /--proto '=https'/);
  assert.match(script, /--max-redirs 0/);
});

test("Windows installer creates a management command", async () => {
  const installer = await readFile(
    new URL("../install/install.ps1", import.meta.url),
  );
  const script = installer.toString("utf8");

  assert.equal(
    installer.some((byte) => byte > 0x7f),
    false,
    "Windows PowerShell 5.1 requires an ASCII-only installer unless UTF-8 BOM is present",
  );
  assert.match(script, /token-usage\.cmd/);
  assert.match(script, /%LOCALAPPDATA%\\TokenUsage\\app/);
  assert.match(script, /%\*/);
  assert.match(script, /Set-Content -Path \$Cli/);
  assert.match(script, /\$CollectorSha256 = "__COLLECTOR_SHA256__"/);
  assert.match(script, /\$PublishedExpected -ne \$CollectorSha256/);
  assert.doesNotMatch(script, /Endpoint|nodejs\.org|Invoke-WebRequest/);
  assert.match(script, /\$Handler\.AllowAutoRedirect = \$false/);
});

test("prepared web installers pin the current collector digest", async () => {
  const collector = await readFile(
    new URL(
      "../../../apps/web/public/collector/token-usage-collector.mjs",
      import.meta.url,
    ),
  );
  const collectorDigest = createHash("sha256")
    .update(collector)
    .digest("hex");
  const generated = await readFile(
    new URL(
      "../../../apps/web/src/generated/collector-assets.ts",
      import.meta.url,
    ),
    "utf8",
  );

  assert.match(generated, new RegExp(collectorDigest));

  for (const fileName of ["install.sh", "install.ps1"]) {
    const template = await readFile(
      new URL(`../install/${fileName}`, import.meta.url),
      "utf8",
    );
    const prepared = await readFile(
      new URL(`../../../apps/web/public/collector/${fileName}`, import.meta.url),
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
    const installerDigest = createHash("sha256")
      .update(prepared)
      .digest("hex");
    assert.match(generated, new RegExp(installerDigest));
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
