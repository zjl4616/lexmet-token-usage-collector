import { verifyRelease } from "../src/auto-update.mjs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const RELEASE_BASE = "https://www.lexmet.com/collector";
const FILES = [
  "update.json",
  "install.sh",
  "install.ps1",
  "repair-antigravity.cmd",
  "token-usage-collector.mjs",
  "token-usage-collector.mjs.sha256",
];

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeEsbuildDependencyPaths(value) {
  return value
    .toString("utf8")
    .replace(
      /^\/\/ .*?@streamparser\/json\/(dist\/mjs\/.*)$/gm,
      "// @streamparser/json/$1",
    );
}

async function downloadExact(fileName) {
  const url = `${RELEASE_BASE}/${fileName}`;
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok || response.url !== url) {
    throw new Error(`Unexpected response for ${url}: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

const online = new Map();
for (const fileName of FILES) {
  online.set(fileName, await downloadExact(fileName));
}

const manifest = JSON.parse(online.get("update.json").toString("utf8"));
verifyRelease(manifest, online.get("token-usage-collector.mjs"));
if (manifest.version !== "0.5.2") throw new Error("Unexpected signed version");

const bundled = await readFile("dist/token-usage-collector.mjs");
const committedBundle = await readFile("release/token-usage-collector.mjs");
const bundleDigest = sha256(bundled);
const checksumText = online
  .get("token-usage-collector.mjs.sha256")
  .toString("utf8")
  .trim();
const publishedDigest = checksumText.split(/\s+/)[0];

if (
  normalizeEsbuildDependencyPaths(bundled) !==
  normalizeEsbuildDependencyPaths(committedBundle)
) {
  throw new Error(
    "Local source build differs from release/token-usage-collector.mjs beyond esbuild path comments",
  );
}
if (sha256(online.get("token-usage-collector.mjs")) !== publishedDigest) {
  throw new Error("Online collector checksum file does not match the online collector");
}

for (const fileName of FILES) {
  const committed = await readFile(`release/${fileName}`);
  if (!committed.equals(online.get(fileName))) {
    throw new Error(`release/${fileName} differs from the online file`);
  }
}

const windowsInstaller = online.get("install.ps1");
if (!windowsInstaller.every((byte) => byte < 128)) {
  throw new Error("Windows installer is not ASCII-only");
}
const windowsRepair = online.get("repair-antigravity.cmd");
if (!windowsRepair.every((byte) => byte < 128)) {
  throw new Error("Windows repair script is not ASCII-only");
}

console.log(
  JSON.stringify(
    {
      collectorVersion: manifest.version,
      releaseSignatureVerified: true,
      sourceBuildSha256: bundleDigest,
      onlineCollectorSha256: publishedDigest,
      installerSha256: {
        unix: sha256(online.get("install.sh")),
        windows: sha256(windowsInstaller),
        windowsRepair: sha256(windowsRepair),
      },
      normalizedSourceBuildMatch: true,
      exactCommittedReleaseOnlineMatch: true,
      windowsInstallerAsciiOnly: true,
    },
    null,
    2,
  ),
);
