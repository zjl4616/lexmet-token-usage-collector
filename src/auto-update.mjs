import { createHash, createPublicKey, verify } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstat, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const FILE = "token-usage-collector.mjs";
const MANIFEST = "https://www.lexmet.com/collector/update.json";
const BUNDLE = "https://www.lexmet.com/collector/token-usage-collector.mjs";
const PUBLIC_KEY = createPublicKey({
  key: Buffer.from("MCowBQYDK2VwAyEAVEI8QbqJwqXX3R1TgcwfrXV/r7zqE47orYbHHjAekyo=", "base64"),
  format: "der", type: "spki",
});
const MAX_BYTES = 4 * 1024 * 1024;
const digest = (data) => createHash("sha256").update(data).digest("hex");
const checksum = (bytes) => digest(bytes) + "  " + FILE + "\n";

function versionParts(version) {
  if (typeof version !== "string" || !/^(?:0|[1-9]\d{0,6})(?:\.(?:0|[1-9]\d{0,6})){2}$/.test(version)) {
    throw new Error("Invalid collector version");
  }
  return version.split(".").map(Number);
}

function newer(candidate, current) {
  const a = versionParts(candidate), b = versionParts(current);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function releaseMessage({ version, size, sha256 }) {
  versionParts(version);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BYTES ||
      typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error("Invalid release metadata");
  return Buffer.from(["LexMet collector v1", FILE, version, size, sha256, ""].join("\n"));
}

export function verifyRelease(manifest, bytes, key = PUBLIC_KEY) {
  if (!manifest || Object.keys(manifest).sort().join(",") !== "sha256,signature,size,version" ||
      typeof manifest.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(manifest.signature) ||
      !verify(null, releaseMessage(manifest), key, Buffer.from(manifest.signature, "base64"))) {
    throw new Error("Invalid collector release signature");
  }
  if (bytes !== undefined && (bytes.length !== manifest.size || digest(bytes) !== manifest.sha256)) {
    throw new Error("Signed release does not match collector");
  }
}

// No API token, device ID, cookies, local account or configurable download URL.
async function download(url, limit, request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await request(url, {
      signal: controller.signal, redirect: "error", credentials: "omit", cache: "no-store",
    });
    if (response.status !== 200 || response.url !== url || response.redirected || !response.body ||
        Number(response.headers.get("content-length")) > limit) throw new Error("Unexpected release response");
    const parts = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > limit) throw new Error("Oversized release");
      parts.push(chunk);
    }
    return Buffer.concat(parts, length);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function updateEnabled(dataDir) {
  try {
    await lstat(path.join(dataDir, "auto-update.disabled"));
    return false;
  } catch (error) {
    if (error.code === "ENOENT") return true;
    throw error;
  }
}

export async function setUpdateEnabled(dataDir, enabled) {
  const marker = path.join(dataDir, "auto-update.disabled");
  if (enabled) return rm(marker, { force: true });
  if (await updateEnabled(dataDir)) await writeFile(marker, "", { mode: 0o600, flag: "wx" });
}

// Called with the sync lock held. Only the official installed entry point is replaced.
// No installer, repair, re-pairing, schedule changes or remote commands.
export async function checkForUpdate(dataDir, entry, current, { request = fetch, key = PUBLIC_KEY } = {}) {
  const dir = path.join(dataDir, "app");
  const target = path.join(dir, FILE);
  if (path.resolve(entry) !== target || !(await updateEnabled(dataDir))) return "disabled";
  if (!(await lstat(dir)).isDirectory() || !(await lstat(target)).isFile()) return "skipped";
  const original = await readFile(target);
  const manifest = JSON.parse((await download(MANIFEST, 4096, request)).toString("utf8"));
  verifyRelease(manifest, undefined, key);
  if (!newer(manifest.version, current)) return "current";
  const next = await download(BUNDLE, manifest.size, request);
  verifyRelease(manifest, next, key);

  const stage = await mkdtemp(path.join(dir, ".update-"));
  const file = path.join(stage, FILE);
  const sum = target + ".sha256";
  try {
    await writeFile(file, next, { mode: 0o700, flag: "wx" });
    const options = { windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 8000, maxBuffer: 4096 };
    execFileSync(process.execPath, ["--check", file], options);
    const reported = execFileSync(process.execPath, [file, "--version"], options).toString().trim();
    if (reported !== manifest.version) throw new Error("Incompatible collector");
    verifyRelease(manifest, await readFile(file), key);
    if (!(await updateEnabled(dataDir)) || !(await readFile(target)).equals(original)) return "skipped";
    await writeFile(file + ".previous", original, { mode: 0o700, flag: "wx" });
    await writeFile(file + ".oldsum", checksum(original), { mode: 0o600, flag: "wx" });
    await writeFile(file + ".sha256", checksum(next), { mode: 0o600, flag: "wx" });
    await rename(file + ".previous", target + ".previous");
    await rename(file + ".sha256", sum);
    try {
      // The last rename is the commit point. Running tasks finish on the previous code.
      await rename(file, target);
    } catch (error) {
      await rename(file + ".oldsum", sum);
      throw error;
    }
    return "installed";
  } finally {
    await rm(stage, { recursive: true, force: true }).catch(() => {});
  }
}
