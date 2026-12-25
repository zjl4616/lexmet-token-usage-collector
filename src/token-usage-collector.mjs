#!/usr/bin/env node

import {
  chmod,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  stat,
  writeFile,
} from "node:fs/promises";
import { createReadStream, existsSync, realpathSync } from "node:fs";
import { homedir, hostname, platform, arch } from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { JSONParser, TokenType } from "@streamparser/json";
import { readPersonalAntigravity } from "./antigravity.mjs";
import { readNativeJson } from "./native-json.mjs";
import { readNativeSqlite } from "./native-sqlite.mjs";
import { checkForUpdate, setUpdateEnabled, updateEnabled } from "./auto-update.mjs";
import pricingCatalog from "./generated-pricing-catalog.mjs";
import {
  ANTIGRAVITY_RETENTION_DAYS,
  ANTIGRAVITY_SOURCE,
  antigravityDoctor,
  compareFamilyLogin,
  matchFamilyRoster,
  antigravitySourceSelection,
  antigravitySqliteRuntime,
  listAntigravityT3Profiles,
  readAntigravityQuota,
  readAntigravityUsage,
  verifyCombinedLogin,
} from "./antigravity.mjs";

import { gzipSync } from "node:zlib";
const VERSION = "0.5.2";
export const PRICING_VERSION = pricingCatalog.catalogVersion;
const STATE_VERSION = 7;
const PAIR_URL =
  "https://api.lexmet.com/api/token/v1/devices/pair";
const HEARTBEAT_URL =
  "https://api.lexmet.com/api/token/v1/devices/heartbeat";
const UPLOAD_URL =
  "https://api.lexmet.com/api/token/v1/usage-events/batch";
const RECONCILE_URL =
  "https://api.lexmet.com/api/token/v1/usage-events/reconcile";
const ANTIGRAVITY_UPLOAD_URL =
  "https://api.lexmet.com/api/token/v1/antigravity/events";
const ALLOWED_NETWORK_URLS = new Set([
  PAIR_URL,
  HEARTBEAT_URL,
  UPLOAD_URL,
  RECONCILE_URL,
  ANTIGRAVITY_UPLOAD_URL,
]);
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;
const UPLOAD_REQUEST_TIMEOUT_MS = 120_000;
const UPLOAD_BATCH_SIZE = 10;
const ANTIGRAVITY_UPLOAD_BATCH_SIZE = 100;
const ANTIGRAVITY_STATUS_COUNTS = [
  "files", "supportedFiles", "failedFiles", "unsupportedFiles",
  "unsupportedSessions", "invalidRows", "unattributedCalls", "excludedCalls", "t3Candidates",
];
const ANTIGRAVITY_INCOMPLETE_MESSAGES = {
  sqlite_unavailable: "SQLite unavailable. Use a Node.js version with node:sqlite or install a compatible sqlite3 and rerun repair.",
  no_source: "No readable Antigravity usage source found. Run token-usage doctor and check where this account stores conversations.",
  unsupported: "Existing Antigravity data uses a storage format this collector cannot read.",
  partial: "Some Antigravity records could not be read. The next scheduled run will retry.",
  profile_required: "Choose a T3 ID from token-usage antigravity-profiles or use default for desktop/CLI, then rerun repair with --antigravity-t3-profile (Windows: -AntigravityT3Profile).",
  upload_failed: "Antigravity upload was not fully acknowledged. The next scheduled run will retry.",
};
const SHANGHAI_DATE_FORMAT = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});
const MAX_JSONL_RECORD_BYTES = 8 * 1024 * 1024;
const MAX_JSON_DEPTH = 64;
const MAX_JSON_STRING_LENGTH = 1024 * 1024;
const MAX_PROJECTED_STRING_LENGTH = 512;
const CODEX_LOG_SUFFIX = /\.jsonl(?:\.zst)?$/;
const CODEX_COMPRESSED_SUFFIX = ".jsonl.zst";
const CODEX_PROJECTION_PATHS = [
  "$.timestamp",
  "$.type",
  "$.payload.id",
  "$.payload.timestamp",
  "$.payload.model_provider",
  "$.payload.model",
  "$.payload.forked_from_id",
  "$.payload.parent_thread_id",
  "$.payload.thread_source",
  "$.payload.source",
  "$.payload.source.subagent.parent_thread_id",
  "$.payload.source.subagent.thread_spawn.parent_thread_id",
  "$.payload.type",
  "$.payload.started_at",
  "$.payload.info.model",
  "$.payload.info.total_token_usage.*",
  "$.payload.info.last_token_usage.*",
];
const CLAUDE_PROJECTION_PATHS = [
  "$.timestamp",
  "$.type",
  "$.sessionId",
  "$.uuid",
  "$.message.id",
  "$.message.model",
  "$.message.usage.*",
  "$.message.usage.cache_creation.ephemeral_5m_input_tokens",
  "$.message.usage.cache_creation.ephemeral_1h_input_tokens",
];
const HERMES_API_CALL_PATTERN =
  /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d{3}) INFO \[([^\]]+)\] agent\.conversation_loop: API call #[^:]+: model=(\S+) provider=(\S+) in=(\d+) out=(\d+) total=(\d+)(?: latency=\S+s)?(?: cache=(\d+)\/\d+ \([^)]*\))?/;
const HOME_DIR = path.resolve(process.env.TOKEN_USAGE_HOME || homedir());
const DATA_DIR =
  process.env.TOKEN_USAGE_DATA_DIR ? path.resolve(process.env.TOKEN_USAGE_DATA_DIR) :
  (process.platform === "win32"
    ? path.join(
        process.env.LOCALAPPDATA || path.join(HOME_DIR, "AppData", "Local"),
        "TokenUsage",
      )
    : path.join(HOME_DIR, ".token-usage"));
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const STATE_PATH = path.join(DATA_DIR, "state.json");
const ANTIGRAVITY_STATE_PATH = path.join(DATA_DIR, "antigravity-state.json");
const STATUS_PATH = path.join(DATA_DIR, "status.json");
const LOG_PATH = path.join(DATA_DIR, "collector.log");
const RUN_LOCK_DIR = path.join(DATA_DIR, ".sync-lock");

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function numberValue(value) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.trunc(Number(value))) : 0;
}

function normalizedModelName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[._\s]+/g, "-")
    .replace(/-+/g, "-");
}

const catalogModelNames = new Map();
for (const modelName of Object.keys(pricingCatalog.models)) {
  catalogModelNames.set(modelName.toLowerCase(), modelName);
  catalogModelNames.set(normalizedModelName(modelName), modelName);
}
for (const [alias, target] of Object.entries(pricingCatalog.aliases || {})) {
  catalogModelNames.set(alias.toLowerCase(), target);
  catalogModelNames.set(normalizedModelName(alias), target);
}

function catalogEntryForModel(model) {
  const value = String(model || "").trim();
  const canonical =
    catalogModelNames.get(value.toLowerCase()) ||
    catalogModelNames.get(normalizedModelName(value));
  if (!canonical) return null;
  const entry = pricingCatalog.models[canonical];
  return entry ? { canonical, ...entry } : null;
}

function componentCostMicros(tokens, rateMicrosPerMillion) {
  const count = BigInt(numberValue(tokens));
  const rate = BigInt(numberValue(rateMicrosPerMillion));
  return Number((count * rate + 500_000n) / 1_000_000n);
}

export function estimateApiCost({
  provider,
  model,
  inputTokens,
  outputTokens,
  cacheReadTokens,
  cacheWriteTokens,
  cacheWrite5mTokens,
  cacheWrite1hTokens,
}) {
  const input = numberValue(inputTokens);
  const output = numberValue(outputTokens);
  const cacheRead = Math.min(input, numberValue(cacheReadTokens));
  const availableForWrite = Math.max(0, input - cacheRead);
  const splitProvided =
    cacheWrite5mTokens !== undefined || cacheWrite1hTokens !== undefined;
  const requestedWrite5m = splitProvided
    ? numberValue(cacheWrite5mTokens)
    : numberValue(cacheWriteTokens);
  const cacheWrite5m = Math.min(availableForWrite, requestedWrite5m);
  const cacheWrite1h = Math.min(
    Math.max(0, availableForWrite - cacheWrite5m),
    splitProvided ? numberValue(cacheWrite1hTokens) : 0,
  );
  const cacheWrite = cacheWrite5m + cacheWrite1h;
  const uncachedInput = Math.max(0, input - cacheRead - cacheWrite);
  const price = catalogEntryForModel(model);
  if (!price) return null;
  const longContext =
    Number.isSafeInteger(price.longContextThresholdTokens) &&
    input > price.longContextThresholdTokens;
  const rates = price.rates || {};
  const inputRate = longContext && rates.longInput !== undefined
    ? rates.longInput
    : rates.input;
  const outputRate = longContext && rates.longOutput !== undefined
    ? rates.longOutput
    : rates.output;
  const cacheReadRate =
    longContext && rates.longCacheRead !== undefined
      ? rates.longCacheRead
      : rates.cacheRead ?? rates.input;
  const cacheWrite5mRate =
    longContext && rates.longCacheWrite5m !== undefined
      ? rates.longCacheWrite5m
      : rates.cacheWrite5m ?? rates.input;
  const cacheWrite1hRate =
    rates.cacheWrite1h ?? cacheWrite5mRate;
  if (
    ![
      inputRate,
      outputRate,
      cacheReadRate,
      cacheWrite5mRate,
      cacheWrite1hRate,
    ].every(Number.isSafeInteger)
  ) {
    return null;
  }

  return {
    estimatedCostMicros:
      componentCostMicros(uncachedInput, inputRate) +
      componentCostMicros(cacheRead, cacheReadRate) +
      componentCostMicros(cacheWrite5m, cacheWrite5mRate) +
      componentCostMicros(cacheWrite1h, cacheWrite1hRate) +
      componentCostMicros(output, outputRate),
    currency: "USD",
    pricingVersion: PRICING_VERSION,
    canonicalModel: price.canonical,
    provider: price.provider || provider,
    pricingConfidence:
      splitProvided || cacheWrite === 0
        ? "catalog_exact"
        : "cache_ttl_assumed_5m",
    longContext,
  };
}

function usageTotal(usage) {
  const cacheWriteSplit =
    numberValue(usage["cache_creation.ephemeral_5m_input_tokens"]) +
    numberValue(usage["cache_creation.ephemeral_1h_input_tokens"]);
  return (
    numberValue(usage.input_tokens) +
    numberValue(usage.output_tokens) +
    numberValue(usage.cache_read_input_tokens) +
    Math.max(numberValue(usage.cache_creation_input_tokens), cacheWriteSplit)
  );
}

function claudeCacheWriteUsage(usage) {
  const total = numberValue(usage.cache_creation_input_tokens);
  const cacheWrite5mTokens = numberValue(
    usage["cache_creation.ephemeral_5m_input_tokens"],
  );
  const cacheWrite1hTokens = numberValue(
    usage["cache_creation.ephemeral_1h_input_tokens"],
  );
  const splitTotal = cacheWrite5mTokens + cacheWrite1hTokens;
  return {
    cacheWrite5mTokens:
      splitTotal > 0 ? cacheWrite5mTokens : total,
    cacheWrite1hTokens:
      splitTotal > 0 ? cacheWrite1hTokens : 0,
    cacheWriteTokens: splitTotal > 0 ? splitTotal : total,
  };
}

function inferProvider(model, fallback = "") {
  const value = `${model} ${fallback}`.toLowerCase();
  if (value.includes("claude") || value.includes("anthropic")) return "Anthropic";
  if (value.includes("gemini") || value.includes("google")) return "Google";
  if (value.includes("deepseek")) return "DeepSeek";
  if (value.includes("glm") || value.includes("zhipu")) return "智谱AI";
  if (value.includes("kimi") || value.includes("moonshot")) return "月之暗面";
  if (value.includes("hunyuan") || value.includes("tencent")) return "腾讯混元";
  if (value.includes("qwen") || value.includes("dashscope")) return "阿里通义";
  if (value.includes("doubao") || value.includes("volc")) return "字节豆包";
  if (
    value.includes("gpt") ||
    value.includes("openai") ||
    value.includes("codex") ||
    /^o\d/.test(value)
  ) {
    return "OpenAI";
  }
  return fallback || "未知服务商";
}

function projectedPath(item) {
  const parts = item.stack
    .map((entry) => entry.key)
    .filter((key) => typeof key === "string" || typeof key === "number");
  if (typeof item.key === "string" || typeof item.key === "number") {
    parts.push(item.key);
  }
  return parts.join(".");
}

function hasNonWhitespace(buffer) {
  for (const byte of buffer) {
    if (byte !== 0x09 && byte !== 0x0d && byte !== 0x20) {
      return true;
    }
  }
  return false;
}

// Node's streaming decoder can finish early at EOF and consume only the first
// frame in a write. Check the framing and keep each write within one frame.
async function* zstdFrameChunks(input) {
  const source = input[Symbol.asyncIterator]();
  let pending = Buffer.alloc(0);

  async function refill() {
    if (pending.length > 0) return true;
    const { value, done } = await source.next();
    if (done) return false;
    pending = value;
    return true;
  }

  function take(length) {
    const part = pending.subarray(0, length);
    pending = pending.subarray(part.length);
    return part;
  }

  async function header(length, allowEof = false) {
    if (length <= pending.length) return take(length);
    const bytes = Buffer.alloc(length);
    let offset = 0;
    while (offset < length) {
      if (!(await refill())) {
        if (allowEof && offset === 0) return null;
        throw new Error("压缩帧不完整");
      }
      offset += take(length - offset).copy(bytes, offset);
    }
    return bytes;
  }

  async function* payload(length) {
    while (length > 0) {
      if (!(await refill())) throw new Error("压缩帧不完整");
      const part = take(length);
      yield part;
      length -= part.length;
    }
  }

  let sawFrame = false;
  for (let magic = await header(4, true); magic; magic = await header(4, true)) {
    const magicNumber = magic.readUInt32LE();
    if ((magicNumber & 0xfffffff0) === 0x184d2a50) {
      // Skippable frames contain application metadata, without JSONL output.
      const size = await header(4);
      yield magic;
      yield size;
      yield* payload(size.readUInt32LE());
      continue;
    }
    if (magicNumber !== 0xfd2fb528) throw new Error("压缩帧头无效");
    sawFrame = true;
    const descriptor = await header(1);
    const singleSegment = Boolean(descriptor[0] & 0x20);
    const hasChecksum = Boolean(descriptor[0] & 0x04);
    const dictionarySize = [0, 1, 2, 4][descriptor[0] & 0x03];
    const sizeFlag = descriptor[0] >>> 6;
    const contentSize = sizeFlag === 0 ? Number(singleSegment) : 1 << sizeFlag;
    yield magic;
    yield descriptor;
    yield await header(Number(!singleSegment) + dictionarySize + contentSize);

    let lastBlock;
    do {
      const blockHeader = await header(3);
      const block = blockHeader.readUIntLE(0, 3);
      const blockType = (block >>> 1) & 3;
      if (blockType === 3) throw new Error("压缩块头无效");
      lastBlock = Boolean(block & 1);
      yield blockHeader;
      yield* payload(blockType === 1 ? 1 : block >>> 3);
    } while (!lastBlock);
    if (hasChecksum) yield await header(4);
  }
  if (!sawFrame) throw new Error("没有找到压缩帧");
}

function requireZstdSupport() {
  if (typeof zlib.createZstdDecompress !== "function") {
    throw new Error(`当前 Node.js ${process.version} 不支持读取 Codex .jsonl.zst 日志，请升级 Node.js`);
  }
}

export async function readProjectedJsonLines(filePath, paths, visitor) {
  const compressed = filePath.endsWith(CODEX_COMPRESSED_SUFFIX);
  let parser = null;
  let projection = null;
  let recordBytes = 0;
  let recordInvalid = false;
  let recordLimitExceeded = false;
  let depth = 0;

  function beginRecord() {
    projection = Object.create(null);
    parser = new JSONParser({
      paths,
      keepStack: false,
      stringBufferSize: 64 * 1024,
      numberBufferSize: 64,
    });
    parser.onToken = ({ token, value, partial }) => {
      if (partial) return;
      if (token === TokenType.LEFT_BRACE || token === TokenType.LEFT_BRACKET) {
        depth += 1;
        if (depth > MAX_JSON_DEPTH) {
          recordLimitExceeded = true;
          throw new Error("JSON 记录嵌套过深");
        }
      } else if (
        token === TokenType.RIGHT_BRACE ||
        token === TokenType.RIGHT_BRACKET
      ) {
        depth = Math.max(0, depth - 1);
      } else if (
        token === TokenType.STRING &&
        typeof value === "string" &&
        value.length > MAX_JSON_STRING_LENGTH
      ) {
        recordLimitExceeded = true;
        throw new Error("JSON 字符串超过安全上限");
      }
    };
    parser.onValue = (item) => {
      const key = projectedPath(item);
      if (!key) return;
      if (
        typeof item.value === "string" &&
        item.value.length > MAX_PROJECTED_STRING_LENGTH
      ) {
        return;
      }
      if (
        typeof item.value === "string" ||
        typeof item.value === "number" ||
        typeof item.value === "boolean" ||
        item.value === null
      ) {
        projection[key] = item.value;
      }
    };
  }

  async function finishRecord() {
    if (parser && !recordInvalid) {
      try {
        if (!parser.isEnded) parser.end();
      } catch {
        recordInvalid = true;
      }
    }
    if (recordInvalid && compressed) {
      const type = projection?.type;
      const subtype = projection?.["payload.type"];
      const canSkipOversizedContent = recordLimitExceeded &&
        typeof type === "string" && type !== "session_meta" && type !== "turn_context" &&
        (type !== "event_msg" || (typeof subtype === "string" &&
          !["token_count", "task_started", "turn_started"].includes(subtype)));
      if (!canSkipOversizedContent) {
        const recordKind = ["session_meta", "turn_context", "event_msg"].includes(type) ? type : "未知类型";
        throw new Error(recordLimitExceeded ? `JSONL ${recordKind} 记录超过安全读取上限` : "JSONL 记录不完整");
      }
      // Keep only the timestamp and kind for replay ordering.
      await visitor({ type, timestamp: projection.timestamp });
    }
    if (parser && !recordInvalid) await visitor(projection);
    parser = null;
    projection = null;
    recordBytes = 0;
    recordInvalid = false;
    recordLimitExceeded = false;
    depth = 0;
  }

  function feed(segment) {
    recordBytes += segment.length;
    if (recordBytes > MAX_JSONL_RECORD_BYTES) {
      recordLimitExceeded = true;
      recordInvalid = true;
      parser = null;
      return;
    }
    if (recordInvalid || segment.length === 0) return;
    if (!parser) {
      if (!hasNonWhitespace(segment)) return;
      beginRecord();
    }
    if (parser.isEnded) {
      if (hasNonWhitespace(segment)) {
        recordInvalid = true;
      }
      return;
    }
    try {
      parser.write(segment);
    } catch {
      recordInvalid = true;
      parser = null;
    }
  }

  async function readRecords(input) {
    for await (const chunk of input) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      let offset = 0;
      for (let index = 0; index < buffer.length; index += 1) {
        if (buffer[index] !== 0x0a) continue;
        feed(buffer.subarray(offset, index));
        await finishRecord();
        offset = index + 1;
      }
      if (offset < buffer.length) {
        feed(buffer.subarray(offset));
      }
    }
    await finishRecord();
  }

  if (!compressed) {
    await readRecords(createReadStream(filePath));
    return;
  }
  requireZstdSupport();
  try {
    await pipeline(createReadStream(filePath), zstdFrameChunks, zlib.createZstdDecompress(), readRecords);
  } catch (error) {
    throw new Error(`无法完整读取 Codex .jsonl.zst 日志（${error.code || error.message}）`, { cause: error });
  }
}

function projectedUsage(record, prefix, fieldNames) {
  const usage = {};
  let found = false;
  for (const fieldName of fieldNames) {
    const key = `${prefix}.${fieldName}`;
    if (Object.hasOwn(record, key)) {
      usage[fieldName] = record[key];
      found = true;
    }
  }
  return found ? usage : null;
}

export async function parseCodexFile(filePath) {
  let sessionId = path.basename(filePath).replace(CODEX_LOG_SUFFIX, "");
  let startedAt = null;
  let endedAt = null;
  let model = "unknown";
  let modelProvider = "";
  let usage = null;
  let estimatedCostMicros = 0;
  let hasPricedUsage = false;
  let hasUnpricedUsage = false;
  let sessionMetaSeen = false;
  const cumulativeUsageSignatures = new Set();

  await readProjectedJsonLines(filePath, CODEX_PROJECTION_PATHS, (record) => {
    const timestamp =
      typeof record.timestamp === "string" ? record.timestamp : null;
    if (timestamp && !startedAt) startedAt = timestamp;
    if (timestamp) endedAt = timestamp;

    if (record.type === "session_meta") {
      if (sessionMetaSeen) return;
      sessionMetaSeen = true;
      if (typeof record["payload.id"] === "string") {
        sessionId = record["payload.id"];
      }
      if (typeof record["payload.model_provider"] === "string") {
        modelProvider = record["payload.model_provider"];
      }
      return;
    }
    if (
      record.type === "turn_context" &&
      typeof record["payload.model"] === "string"
    ) {
      model = record["payload.model"];
      return;
    }
    if (
      record.type === "event_msg" &&
      record["payload.type"] === "token_count"
    ) {
      if (typeof record["payload.info.model"] === "string") {
        model = record["payload.info.model"];
      }
      const total = projectedUsage(
        record,
        "payload.info.total_token_usage",
        [
          "input_tokens",
          "cached_input_tokens",
          "cache_write_input_tokens",
          "output_tokens",
          "reasoning_output_tokens",
          "total_tokens",
        ],
      );
      if (total) {
        usage = total;
        const signature = [
          numberValue(total.input_tokens),
          numberValue(total.cached_input_tokens),
          numberValue(total.cache_write_input_tokens),
          numberValue(total.output_tokens),
          numberValue(total.total_tokens),
        ].join(":");
        if (!cumulativeUsageSignatures.has(signature)) {
          cumulativeUsageSignatures.add(signature);
          const last =
            projectedUsage(record, "payload.info.last_token_usage", [
              "input_tokens",
              "cached_input_tokens",
              "cache_write_input_tokens",
              "output_tokens",
            ]) || total;
          const priced = estimateApiCost({
            provider: inferProvider(model, modelProvider),
            model,
            inputTokens: last.input_tokens,
            outputTokens: last.output_tokens,
            cacheReadTokens: last.cached_input_tokens,
            cacheWriteTokens: last.cache_write_input_tokens,
          });
          if (priced) {
            hasPricedUsage = true;
            estimatedCostMicros += priced.estimatedCostMicros;
          } else {
            hasUnpricedUsage = true;
          }
        }
      }
    }
  });

  if (!usage || !startedAt) return null;
  const inputTokens = numberValue(usage.input_tokens);
  const outputTokens = numberValue(usage.output_tokens);
  const cacheReadTokens = numberValue(usage.cached_input_tokens);
  const cacheWriteTokens = numberValue(usage.cache_write_input_tokens);
  const pricingCalculated = hasPricedUsage && !hasUnpricedUsage;
  return {
    eventId: sessionId,
    provider: inferProvider(model, modelProvider),
    source: "Codex",
    model,
    startedAt,
    endedAt,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens: numberValue(usage.reasoning_output_tokens),
    totalTokens: Math.max(
      numberValue(usage.total_tokens),
      inputTokens + outputTokens,
    ),
    estimatedCostMicros: pricingCalculated ? estimatedCostMicros : 0,
    currency: "USD",
    pricingVersion: pricingCalculated ? PRICING_VERSION : "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION,
  };
}

export async function parseClaudeFile(filePath) {
  let sessionId = path.basename(filePath, ".jsonl");
  let startedAt = null;
  let endedAt = null;
  let model = "unknown";
  const messages = new Map();

  await readProjectedJsonLines(filePath, CLAUDE_PROJECTION_PATHS, (record) => {
    if (typeof record.sessionId === "string") sessionId = record.sessionId;
    const timestamp =
      typeof record.timestamp === "string" ? record.timestamp : null;
    if (timestamp && !startedAt) startedAt = timestamp;
    if (timestamp) endedAt = timestamp;
    if (record.type !== "assistant") return;

    const usage = projectedUsage(record, "message.usage", [
      "input_tokens",
      "output_tokens",
      "cache_read_input_tokens",
      "cache_creation_input_tokens",
      "cache_creation.ephemeral_5m_input_tokens",
      "cache_creation.ephemeral_1h_input_tokens",
    ]);
    if (!usage) return;
    if (
      typeof record["message.model"] === "string" &&
      record["message.model"] !== "<synthetic>"
    ) {
      model = record["message.model"];
    }
    const key =
      (typeof record["message.id"] === "string" && record["message.id"]) ||
      (typeof record.uuid === "string" && record.uuid) ||
      `${timestamp || "unknown"}-${messages.size}`;
    const previous = messages.get(key);
    if (!previous || usageTotal(usage) >= usageTotal(previous.usage)) {
      messages.set(key, { usage, model });
    }
  });

  if (messages.size === 0 || !startedAt) return null;
  const totals = {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
  };
  let estimatedCostMicros = 0;
  let pricingCalculated = true;
  for (const message of messages.values()) {
    const usage = message.usage;
    totals.inputTokens += numberValue(usage.input_tokens);
    totals.outputTokens += numberValue(usage.output_tokens);
    totals.cacheReadTokens += numberValue(usage.cache_read_input_tokens);
    const cacheWrites = claudeCacheWriteUsage(usage);
    totals.cacheWriteTokens += cacheWrites.cacheWriteTokens;
    totals.cacheWrite5mTokens += cacheWrites.cacheWrite5mTokens;
    totals.cacheWrite1hTokens += cacheWrites.cacheWrite1hTokens;
    const priced = estimateApiCost({
      provider: "Anthropic",
      model: message.model,
      inputTokens:
        numberValue(usage.input_tokens) +
        numberValue(usage.cache_read_input_tokens) +
        cacheWrites.cacheWriteTokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens,
      cacheWriteTokens: cacheWrites.cacheWriteTokens,
      cacheWrite5mTokens: cacheWrites.cacheWrite5mTokens,
      cacheWrite1hTokens: cacheWrites.cacheWrite1hTokens,
    });
    if (priced) {
      estimatedCostMicros += priced.estimatedCostMicros;
    } else {
      pricingCalculated = false;
    }
  }
  const inputTokens =
    totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
  return {
    eventId: sessionId,
    provider: "Anthropic",
    source: "Claude Code",
    model,
    startedAt,
    endedAt,
    inputTokens,
    outputTokens: totals.outputTokens,
    cacheReadTokens: totals.cacheReadTokens,
    cacheWriteTokens: totals.cacheWriteTokens,
    cacheWrite5mTokens: totals.cacheWrite5mTokens,
    cacheWrite1hTokens: totals.cacheWrite1hTokens,
    reasoningTokens: 0,
    totalTokens: inputTokens + totals.outputTokens,
    estimatedCostMicros: pricingCalculated ? estimatedCostMicros : 0,
    currency: "USD",
    pricingVersion: pricingCalculated ? PRICING_VERSION : "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION,
  };
}

function hermesTimestamp(value) {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value.replace(" ", "T").replace(",", "."));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function parseHermesLogLine(line) {
  const match = HERMES_API_CALL_PATTERN.exec(String(line || ""));
  if (!match) return null;
  const startedAt = hermesTimestamp(match[1]);
  if (!startedAt) return null;
  const promptTokens = numberValue(match[5]);
  const outputTokens = numberValue(match[6]);
  const cacheReadTokens = Math.min(promptTokens, numberValue(match[8]));
  if (promptTokens + outputTokens <= 0) return null;
  return {
    sessionId: match[2],
    model: match[3],
    provider: inferProvider(match[3], match[4]),
    startedAt,
    inputTokens: promptTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    totalTokens: promptTokens + outputTokens,
  };
}

export async function parseHermesLogFile(filePath) {
  const records = [];
  let content = "";
  try {
    content = await readFile(filePath, "utf8");
  } catch {
    return records;
  }
  for (const line of content.split(/\r?\n/)) {
    const record = parseHermesLogLine(line);
    if (record) records.push(record);
  }
  return records;
}

function aggregateHermesUsage(target, record) {
  target.calls += 1;
  target.inputTokens += Math.max(
    0,
    numberValue(record.inputTokens) -
      numberValue(record.cacheReadTokens) -
      numberValue(record.cacheWriteTokens),
  );
  target.outputTokens += numberValue(record.outputTokens);
  target.cacheReadTokens += numberValue(record.cacheReadTokens);
  target.cacheWriteTokens += numberValue(record.cacheWriteTokens);
  target.reasoningTokens += numberValue(record.reasoningTokens);
  target.totalTokens += numberValue(record.totalTokens);
}

function hermesUsageResidual(row, logged) {
  const inputTokens = Math.max(
    0,
    numberValue(row.input_tokens) - numberValue(logged?.inputTokens),
  );
  const outputTokens = Math.max(
    0,
    numberValue(row.output_tokens) - numberValue(logged?.outputTokens),
  );
  const cacheReadTokens = Math.max(
    0,
    numberValue(row.cache_read_tokens) - numberValue(logged?.cacheReadTokens),
  );
  const cacheWriteTokens = Math.max(
    0,
    numberValue(row.cache_write_tokens) - numberValue(logged?.cacheWriteTokens),
  );
  const reasoningTokens = Math.max(
    0,
    numberValue(row.reasoning_tokens) - numberValue(logged?.reasoningTokens),
  );
  const totalTokens =
    inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
  return {
    inputTokens: inputTokens + cacheReadTokens + cacheWriteTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheWrite5mTokens: cacheWriteTokens,
    cacheWrite1hTokens: 0,
    reasoningTokens,
    totalTokens,
  };
}

async function readHermesUsageRows(dbPath) {
  if (!existsSync(dbPath)) return [];
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    return [];
  }
  let database;
  try {
    database = new DatabaseSync(dbPath, { readOnly: true });
    return database
      .prepare(
        `SELECT session_id, model, billing_provider, task, api_call_count,
                input_tokens, output_tokens, cache_read_tokens,
                cache_write_tokens, reasoning_tokens, first_seen, last_seen
           FROM session_model_usage
          WHERE model IS NOT NULL AND model != ''`,
      )
      .all();
  } catch {
    return [];
  } finally {
    try {
      database?.close();
    } catch {
      // The database is a best-effort supplement to the log parser.
    }
  }
}

function hermesResidualTimestamp(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const parsed = new Date(number * 1000);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export async function buildHermesUsageEvents({
  hermesLogFiles = [],
  hermesDatabaseFiles = [],
} = {}) {
  const records = [];
  for (const filePath of hermesLogFiles) {
    records.push(...(await parseHermesLogFile(filePath)));
  }

  const loggedBySessionModel = new Map();
  const buckets = new Map();
  const seenLogRecords = new Set();
  for (const record of records) {
    const recordKey = [
      record.sessionId,
      record.model,
      record.startedAt,
      record.inputTokens,
      record.outputTokens,
      record.cacheReadTokens,
      record.cacheWriteTokens,
    ].join("\n");
    if (seenLogRecords.has(recordKey)) continue;
    seenLogRecords.add(recordKey);
    const key = `${record.sessionId}\n${record.model}`;
    const logged = loggedBySessionModel.get(key) || {
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      totalTokens: 0,
    };
    aggregateHermesUsage(logged, record);
    loggedBySessionModel.set(key, logged);
    addDailyUsage(
      buckets,
      {
        source: "Hermes",
        sessionId: record.sessionId,
        provider: record.provider,
        model: record.model,
      },
      record.startedAt,
      record,
    );
  }

  for (const dbPath of hermesDatabaseFiles) {
    for (const row of await readHermesUsageRows(dbPath)) {
      const model = String(row.model || "unknown");
      const sessionId = String(row.session_id || "unknown");
      const key = `${sessionId}\n${model}`;
      const logged = loggedBySessionModel.get(key);
      const isAuxiliary = String(row.task || "") !== "";
      const usage = isAuxiliary
        ? hermesUsageResidual(row, null)
        : hermesUsageResidual(row, logged);
      const timestamp = hermesResidualTimestamp(row.last_seen) ||
        hermesResidualTimestamp(row.first_seen);
      if (!timestamp || usage.totalTokens <= 0) continue;
      addDailyUsage(
        buckets,
        {
          source: "Hermes",
          sessionId,
          provider: inferProvider(model, row.billing_provider),
          model,
        },
        timestamp,
        usage,
      );
    }
  }
  return finalizeDailyEvents(buckets);
}

function dateInShanghai(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = SHANGHAI_DATE_FORMAT.formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function normalizedUsageSnapshot(usage) {
  const inputTokens = numberValue(usage && usage.input_tokens);
  const outputTokens = numberValue(usage && usage.output_tokens);
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens: Math.min(
      inputTokens,
      numberValue(usage && usage.cached_input_tokens),
    ),
    cacheWriteTokens: Math.min(
      inputTokens,
      numberValue(usage && usage.cache_write_input_tokens),
    ),
    reasoningTokens: numberValue(usage && usage.reasoning_output_tokens),
    totalTokens: Math.max(
      numberValue(usage && usage.total_tokens),
      inputTokens + outputTokens,
    ),
  };
}

function usageDelta(current, previous) {
  const inputTokens = Math.max(
    0,
    current.inputTokens - previous.inputTokens,
  );
  const outputTokens = Math.max(
    0,
    current.outputTokens - previous.outputTokens,
  );
  const cacheReadTokens = Math.min(
    inputTokens,
    Math.max(0, current.cacheReadTokens - previous.cacheReadTokens),
  );
  const cacheWriteTokens = Math.min(
    Math.max(0, inputTokens - cacheReadTokens),
    Math.max(0, current.cacheWriteTokens - previous.cacheWriteTokens),
  );
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheWrite5mTokens: cacheWriteTokens,
    cacheWrite1hTokens: 0,
    reasoningTokens: Math.max(
      0,
      current.reasoningTokens - previous.reasoningTokens,
    ),
    totalTokens: Math.max(
      inputTokens + outputTokens,
      current.totalTokens - previous.totalTokens,
    ),
  };
}

function dailyEventKey({ source, sessionId, date, model, pricingTier }) {
  return [source, sessionId, date, model, pricingTier].join("\n");
}

function addDailyUsage(buckets, identity, timestamp, usage) {
  const date = dateInShanghai(timestamp);
  if (!date || usage.totalTokens <= 0) return;
  const priced = estimateApiCost({
    provider: identity.provider,
    model: identity.model,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
    cacheWriteTokens: usage.cacheWriteTokens,
    cacheWrite5mTokens: usage.cacheWrite5mTokens,
    cacheWrite1hTokens: usage.cacheWrite1hTokens,
  });
  const pricingTier = priced?.longContext ? "long_context" : "standard";
  const key = dailyEventKey({ ...identity, date, pricingTier });
  const existing = buckets.get(key) || {
    ...identity,
    date,
    pricingTier,
    startedAt: timestamp,
    endedAt: timestamp,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    estimatedCostMicros: 0,
    hasPricedUsage: false,
    hasUnpricedUsage: false,
  };
  existing.startedAt = earliestIso(existing.startedAt, timestamp);
  existing.endedAt = latestIso(existing.endedAt, timestamp);
  for (const field of [
    "inputTokens",
    "outputTokens",
    "cacheReadTokens",
    "cacheWriteTokens",
    "cacheWrite5mTokens",
    "cacheWrite1hTokens",
    "reasoningTokens",
    "totalTokens",
  ]) {
    existing[field] += numberValue(usage[field]);
  }
  if (priced) {
    existing.hasPricedUsage = true;
    existing.estimatedCostMicros += priced.estimatedCostMicros;
  } else {
    existing.hasUnpricedUsage = true;
  }
  buckets.set(key, existing);
}

function finalizeDailyEvents(buckets) {
  return Array.from(buckets.values())
    .map((bucket) => {
      const pricingCalculated =
        bucket.hasPricedUsage && !bucket.hasUnpricedUsage;
      const eventHash = createHash("sha256")
        .update(
          dailyEventKey({
            source: bucket.source,
            sessionId: bucket.sessionId,
            date: bucket.date,
            model: bucket.model,
            pricingTier: bucket.pricingTier,
          }),
          "utf8",
        )
        .digest("hex");
      return {
        eventId: `daily_${eventHash}`,
        provider: bucket.provider,
        source: bucket.source,
        model: bucket.model,
        pricingTier: bucket.pricingTier,
        startedAt: bucket.startedAt,
        endedAt: bucket.endedAt,
        inputTokens: bucket.inputTokens,
        outputTokens: bucket.outputTokens,
        cacheReadTokens: bucket.cacheReadTokens,
        cacheWriteTokens: bucket.cacheWriteTokens,
        cacheWrite5mTokens: bucket.cacheWrite5mTokens,
        cacheWrite1hTokens: bucket.cacheWrite1hTokens,
        reasoningTokens: bucket.reasoningTokens,
        totalTokens: Math.max(
          bucket.totalTokens,
          bucket.inputTokens + bucket.outputTokens,
        ),
        estimatedCostMicros: pricingCalculated
          ? bucket.estimatedCostMicros
          : 0,
        currency: "USD",
        pricingVersion: pricingCalculated
          ? PRICING_VERSION
          : "not_calculated",
        confidence: "local_structured_daily",
        collectorVersion: VERSION,
      };
    })
    .sort(
      (left, right) =>
        left.startedAt.localeCompare(right.startedAt) ||
        left.eventId.localeCompare(right.eventId),
    );
}

async function readCodexUsagePoints(filePath) {
  let sessionId = path.basename(filePath).replace(CODEX_LOG_SUFFIX, "");
  let model = "unknown";
  let modelProvider = "";
  let forkedFromId = null;
  let parentThreadId = null;
  let sessionStartedAtMs = null;
  let isSubagent = false;
  let sessionMetaCount = 0;
  let parsedRecordCount = 0;
  let rawTokenCount = 0;
  let logicalTimestamp = Number.NEGATIVE_INFINITY;
  let firstTaskBoundary = null;
  let ownTaskBoundary = null;
  const taskBoundaries = [];
  const points = [];

  await readProjectedJsonLines(filePath, CODEX_PROJECTION_PATHS, (record) => {
    parsedRecordCount += 1;
    const recordTimestampMs = timestampMs(record.timestamp);
    if (recordTimestampMs !== null) {
      logicalTimestamp = Math.max(logicalTimestamp, recordTimestampMs);
    }
    if (record.type === "session_meta") {
      sessionMetaCount += 1;
      if (sessionMetaCount === 1) {
        if (typeof record["payload.id"] === "string") {
          sessionId = record["payload.id"];
        }
        if (typeof record["payload.model_provider"] === "string") {
          modelProvider = record["payload.model_provider"];
        }
        forkedFromId =
          typeof record["payload.forked_from_id"] === "string"
            ? record["payload.forked_from_id"]
            : null;
        parentThreadId =
          [
            record["payload.parent_thread_id"],
            record["payload.source.subagent.thread_spawn.parent_thread_id"],
            record["payload.source.subagent.parent_thread_id"],
          ].find((value) => typeof value === "string" && value) || null;
        const source = record["payload.source"];
        isSubagent =
          record["payload.thread_source"] === "subagent" ||
          source === "subagent" ||
          Boolean(parentThreadId);
        sessionStartedAtMs =
          timestampMs(record["payload.timestamp"]) ?? recordTimestampMs;
      }
      return;
    }
    if (
      record.type === "turn_context" &&
      typeof record["payload.model"] === "string"
    ) {
      model = record["payload.model"];
      return;
    }
    if (
      record.type === "event_msg" &&
      ["task_started", "turn_started"].includes(record["payload.type"])
    ) {
      const boundary = {
        recordIndex: parsedRecordCount,
        rawTokenCount,
        startedAtMs: epochMs(record["payload.started_at"]),
      };
      taskBoundaries.push(boundary);
      firstTaskBoundary ||= boundary;
      if (
        sessionStartedAtMs !== null &&
        boundary.startedAtMs !== null &&
        Math.abs(boundary.startedAtMs - sessionStartedAtMs) <= 5_000
      ) {
        ownTaskBoundary = boundary;
      }
      return;
    }
    if (
      record.type !== "event_msg" ||
      record["payload.type"] !== "token_count" ||
      typeof record.timestamp !== "string"
    ) {
      return;
    }
    rawTokenCount += 1;
    if (typeof record["payload.info.model"] === "string") {
      model = record["payload.info.model"];
    }
    const cumulativeUsage = projectedUsage(
      record,
      "payload.info.total_token_usage",
      [
        "input_tokens",
        "cached_input_tokens",
        "cache_write_input_tokens",
        "output_tokens",
        "reasoning_output_tokens",
        "total_tokens",
      ],
    );
    if (!cumulativeUsage) return;
    const lastUsage = projectedUsage(
      record,
      "payload.info.last_token_usage",
      [
        "input_tokens",
        "cached_input_tokens",
        "cache_write_input_tokens",
        "output_tokens",
        "reasoning_output_tokens",
        "total_tokens",
      ],
    );
    points.push({
      timestamp: record.timestamp,
      model,
      provider: inferProvider(model, modelProvider),
      usage: normalizedUsageSnapshot(cumulativeUsage),
      lastUsage: lastUsage ? normalizedUsageSnapshot(lastUsage) : null,
      fingerprint: codexTokenFingerprint(record),
      rawTokenIndex: rawTokenCount,
      recordIndex: parsedRecordCount,
      logicalTimestamp:
        logicalTimestamp === Number.NEGATIVE_INFINITY
          ? Number.POSITIVE_INFINITY
          : logicalTimestamp,
    });
  });
  return {
    filePath,
    sessionId,
    forkedFromId,
    parentThreadId,
    sessionStartedAtMs,
    isSubagent,
    sessionMetaCount,
    parsedRecordCount,
    rawTokenCount,
    tokenTimes: points.map((point) => point.logicalTimestamp),
    tokenFingerprints: points.map((point) => point.fingerprint),
    taskBoundaries,
    firstTaskBoundary,
    ownTaskBoundary,
    points,
  };
}

function timestampMs(value) {
  if (typeof value !== "string" || !value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function epochMs(value) {
  const numeric =
    typeof value === "string" && value.trim()
      ? Number(value)
      : value;
  if (!Number.isFinite(numeric)) return null;
  return numeric < 1e12 ? numeric * 1000 : numeric;
}

function codexTokenFingerprint(record) {
  const fields = [
    "payload.info.model",
    "payload.model",
    "payload.info.total_token_usage.input_tokens",
    "payload.info.total_token_usage.cached_input_tokens",
    "payload.info.total_token_usage.cache_write_input_tokens",
    "payload.info.total_token_usage.output_tokens",
    "payload.info.total_token_usage.reasoning_output_tokens",
    "payload.info.total_token_usage.total_tokens",
    "payload.info.last_token_usage.input_tokens",
    "payload.info.last_token_usage.cached_input_tokens",
    "payload.info.last_token_usage.cache_write_input_tokens",
    "payload.info.last_token_usage.output_tokens",
    "payload.info.last_token_usage.reasoning_output_tokens",
    "payload.info.last_token_usage.total_tokens",
  ];
  return createHash("sha256")
    .update(
      fields
        .map((field) =>
          Object.hasOwn(record, field) ? JSON.stringify(record[field]) : "",
        )
        .join("\n"),
      "utf8",
    )
    .digest("base64url")
    .slice(0, 20);
}

function upperBound(sorted, target) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = low + ((high - low) >> 1);
    if (sorted[middle] <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function longestReplayPrefix(child, parent) {
  if (child.length === 0 || parent.length === 0) return 0;
  const prefix = new Array(child.length).fill(0);
  for (let index = 1, matched = 0; index < child.length; index += 1) {
    while (matched > 0 && child[index] !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (child[index] === child[matched]) matched += 1;
    prefix[index] = matched;
  }
  let matched = 0;
  for (let index = 0; index < parent.length; index += 1) {
    while (matched > 0 && parent[index] !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (parent[index] === child[matched]) matched += 1;
    if (matched === child.length && index < parent.length - 1) {
      matched = prefix[matched - 1];
    }
  }
  return matched;
}

function longestPartialReplayPrefix(child, parent) {
  if (child.length === 0 || parent.length === 0) return 0;
  const prefix = new Array(child.length).fill(0);
  for (let index = 1, matched = 0; index < child.length; index += 1) {
    while (matched > 0 && child[index] !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (child[index] === child[matched]) matched += 1;
    prefix[index] = matched;
  }
  let matched = 0;
  let longest = 0;
  for (const fingerprint of parent) {
    while (matched > 0 && fingerprint !== child[matched]) {
      matched = prefix[matched - 1];
    }
    if (fingerprint === child[matched]) matched += 1;
    longest = Math.max(longest, matched);
    if (matched === child.length) matched = prefix[matched - 1];
  }
  return longest;
}

function codexReplayBoundary(rollout, sessionsById) {
  const parentId =
    rollout.forkedFromId ||
    (rollout.isSubagent ? rollout.parentThreadId : null);
  const parent = parentId ? sessionsById.get(parentId) : null;
  const parentAtSpawn =
    parent && rollout.sessionStartedAtMs !== null
      ? upperBound(parent.tokenTimes, rollout.sessionStartedAtMs)
      : 0;
  const parentSnapshot = parent
    ? parent.tokenFingerprints.slice(0, parentAtSpawn)
    : [];
  const replayTokenCount = longestReplayPrefix(
    rollout.tokenFingerprints,
    parentSnapshot,
  );
  const partialReplayTokenCount = rollout.isSubagent
    ? longestPartialReplayPrefix(
        rollout.tokenFingerprints,
        parentSnapshot,
      )
    : 0;

  if (rollout.isSubagent) {
    const matchedBoundary =
      replayTokenCount > 0
        ? rollout.taskBoundaries
            .filter(
              (boundary) =>
                boundary.rawTokenCount === replayTokenCount &&
                boundary.startedAtMs !== null &&
                rollout.sessionStartedAtMs !== null &&
                boundary.startedAtMs >=
                  Math.floor(rollout.sessionStartedAtMs / 1000) * 1000,
            )
            .at(-1) || null
        : null;
    const direct =
      matchedBoundary ||
      rollout.ownTaskBoundary ||
      (rollout.sessionMetaCount === 1 && !rollout.forkedFromId
        ? rollout.firstTaskBoundary
        : null);
    return {
      rawTokenCount: Math.max(
        replayTokenCount,
        partialReplayTokenCount,
        direct?.rawTokenCount || 0,
      ),
      recordIndex: direct?.recordIndex ?? null,
    };
  }
  return {
    rawTokenCount: rollout.forkedFromId ? replayTokenCount : 0,
    recordIndex: null,
  };
}

async function readClaudeUsagePoints(filePath) {
  let sessionId = path.basename(filePath, ".jsonl");
  const points = [];
  await readProjectedJsonLines(filePath, CLAUDE_PROJECTION_PATHS, (record) => {
    if (typeof record.sessionId === "string") {
      sessionId = record.sessionId;
    }
    if (
      record.type !== "assistant" ||
      typeof record.timestamp !== "string"
    ) {
      return;
    }
    const usage = projectedUsage(record, "message.usage", [
      "input_tokens",
      "output_tokens",
      "cache_read_input_tokens",
      "cache_creation_input_tokens",
      "cache_creation.ephemeral_5m_input_tokens",
      "cache_creation.ephemeral_1h_input_tokens",
    ]);
    if (!usage) return;
    const model =
      typeof record["message.model"] === "string" &&
      record["message.model"] !== "<synthetic>"
        ? record["message.model"]
        : "unknown";
    const cacheReadTokens = numberValue(usage.cache_read_input_tokens);
    const cacheWrites = claudeCacheWriteUsage(usage);
    const cacheWriteTokens = cacheWrites.cacheWriteTokens;
    const uncachedInputTokens = numberValue(usage.input_tokens);
    const inputTokens =
      uncachedInputTokens + cacheReadTokens + cacheWriteTokens;
    const outputTokens = numberValue(usage.output_tokens);
    points.push({
      sessionId,
      messageId:
        (typeof record["message.id"] === "string" &&
          record["message.id"]) ||
        (typeof record.uuid === "string" && record.uuid) ||
        `${record.timestamp}-${points.length}`,
      timestamp: record.timestamp,
      model,
      provider: "Anthropic",
      usage: {
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        cacheWrite5mTokens: cacheWrites.cacheWrite5mTokens,
        cacheWrite1hTokens: cacheWrites.cacheWrite1hTokens,
        reasoningTokens: 0,
        totalTokens: inputTokens + outputTokens,
      },
    });
  });
  return points;
}

export async function buildDailyUsageEvents({
  codexFiles = [],
  claudeFiles = [],
  hermesLogFiles = [],
  hermesDatabaseFiles = [],
} = {}) {
  const buckets = new Map();
  const codexSessions = new Map();
  for (const filePath of codexFiles) {
    const rollout = await readCodexUsagePoints(filePath);
    const previous = codexSessions.get(rollout.sessionId);
    const completeness = previous && (
      rollout.parsedRecordCount - previous.parsedRecordCount ||
      rollout.rawTokenCount - previous.rawTokenCount ||
      rollout.points.length - previous.points.length
    );
    if (!previous || completeness > 0) {
      codexSessions.set(rollout.sessionId, rollout);
    }
  }

  for (const [sessionId, rollout] of codexSessions) {
    const boundary = codexReplayBoundary(rollout, codexSessions);
    let previous = null;
    let previousCumulativeTotal = null;
    for (const point of rollout.points) {
      const isReplay =
        point.rawTokenIndex <= boundary.rawTokenCount ||
        (boundary.recordIndex !== null &&
          point.recordIndex < boundary.recordIndex);
      const duplicateEmission =
        point.usage.totalTokens > 0 &&
        point.usage.totalTokens === previousCumulativeTotal;
      let incremental = point.lastUsage;
      if (!incremental) {
        if (!previous) {
          incremental = point.usage;
        } else if (point.usage.totalTokens > previous.totalTokens) {
          incremental = usageDelta(point.usage, previous);
        } else if (point.usage.totalTokens < previous.totalTokens) {
          // Older Codex logs may omit last_token_usage. A lower cumulative
          // snapshot after a later timestamp is a counter reset, not a duplicate.
          incremental = point.usage;
        }
      }
      previous = point.usage;
      previousCumulativeTotal = point.usage.totalTokens;
      if (
        isReplay ||
        duplicateEmission ||
        !incremental ||
        incremental.totalTokens <= 0
      ) {
        continue;
      }
      addDailyUsage(
        buckets,
        {
          source: "Codex",
          sessionId,
          provider: point.provider,
          model: point.model,
        },
        point.timestamp,
        incremental,
      );
    }
  }

  const claudeMessages = new Map();
  for (const filePath of claudeFiles) {
    for (const point of await readClaudeUsagePoints(filePath)) {
      const key = `${point.sessionId}\n${point.messageId}`;
      const previous = claudeMessages.get(key);
      if (
        !previous ||
        point.usage.totalTokens > previous.usage.totalTokens ||
        (point.usage.totalTokens === previous.usage.totalTokens &&
          Date.parse(point.timestamp) < Date.parse(previous.timestamp))
      ) {
        claudeMessages.set(key, point);
      }
    }
  }
  for (const point of claudeMessages.values()) {
    addDailyUsage(
      buckets,
      {
        source: "Claude Code",
        sessionId: point.sessionId,
        provider: point.provider,
        model: point.model,
      },
      point.timestamp,
      point.usage,
    );
  }
  const events = finalizeDailyEvents(buckets);
  const hermesEvents = await buildHermesUsageEvents({
    hermesLogFiles,
    hermesDatabaseFiles,
  });
  return [...events, ...hermesEvents].sort(
    (left, right) =>
      left.startedAt.localeCompare(right.startedAt) ||
      left.eventId.localeCompare(right.eventId),
  );
}

async function listFilesMatching(root, predicate) {
  const result = [];
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch (error) {
      // Missing roots are normal for tools the user has never installed.
      if (current === root && error.code === "ENOENT") continue;
      throw new Error(`无法完整扫描日志目录（${error.code || "读取失败"}）`, { cause: error });
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.isFile() && predicate(entry.name, fullPath)) {
        result.push(fullPath);
      }
    }
  }
  return result;
}

async function listHermesLogFiles() {
  const roots = [
    path.join(HOME_DIR, ".hermes", "logs"),
    path.join(HOME_DIR, ".hermes", "profiles"),
  ];
  const files = [];
  for (const root of roots) {
    files.push(
      ...(await listFilesMatching(
        root,
        (name) => name === "agent.log" || /^agent\.log\.\d+$/.test(name),
      )),
    );
  }
  return files;
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function writePrivateJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  if (process.platform !== "win32") {
    await chmod(filePath, 0o600);
  }
}

async function replacePrivateJson(filePath, value) {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  try {
    await writePrivateJson(temporary, value);
    await rename(temporary, filePath);
  } finally {
    await rm(temporary, { force: true });
  }
}

function isProcessRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

async function removeEmptyRunLock() {
  try {
    await rmdir(RUN_LOCK_DIR);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return true;
    if (error.code === "ENOTEMPTY" || error.code === "EEXIST") return false;
    throw error;
  }
}

async function clearAbandonedRunLock() {
  const markers = await readdir(RUN_LOCK_DIR).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!markers) return true;
  if (!markers.length && Date.now() - (await stat(RUN_LOCK_DIR).catch(() => ({ mtimeMs: 0 }))).mtimeMs < 5000) {
    return false;
  }
  for (const name of markers) {
    const match = /^(\d+)-[a-f0-9-]{36}$/.exec(name);
    if (!match || isProcessRunning(Number(match[1]))) return false;
    await rm(path.join(RUN_LOCK_DIR, name), { force: true });
  }
  return removeEmptyRunLock();
}

async function tryLockRun() {
  try {
    await mkdir(RUN_LOCK_DIR, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (!(await clearAbandonedRunLock())) return null;
    try {
      await mkdir(RUN_LOCK_DIR, { mode: 0o700 });
    } catch (retryError) {
      if (retryError.code === "EEXIST") return null;
      throw retryError;
    }
  }
  const name = `${process.pid}-${randomUUID()}`;
  const marker = path.join(RUN_LOCK_DIR, name);
  await writeFile(marker, "", { flag: "wx", mode: 0o600 });
  // A new owner must be the sole marker before it changes sync state.
  const markers = await readdir(RUN_LOCK_DIR);
  if (markers.length === 1 && markers[0] === name) return marker;
  await rm(marker, { force: true });
  await removeEmptyRunLock();
  return null;
}

async function withRunLock(task, { wait = false } = {}) {
  await mkdir(DATA_DIR, { recursive: true });
  const deadline = Date.now() + (wait ? 15_000 : 0);
  let marker = await tryLockRun();
  while (!marker && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    marker = await tryLockRun();
  }
  if (!marker) {
    console.log("A collector sync is already running.");
    if (wait) process.exitCode = 2;
    return;
  }
  try {
    await task();
  } finally {
    await rm(marker, { force: true });
    await removeEmptyRunLock();
  }
}

async function fileSignature(filePath) {
  const metadata = await stat(filePath);
  return `${metadata.size}:${Math.trunc(metadata.mtimeMs)}`;
}

function stateFileKey(sourceId, root, filePath) {
  const relativePath = path.relative(root, filePath).split(path.sep).join("/");
  const digest = createHash("sha256")
    .update(relativePath, "utf8")
    .digest("hex");
  return `${sourceId}:${digest}`;
}

function sessionStateKey(event) {
  return createHash("sha256")
    .update(`${event.source}\n${event.eventId}`, "utf8")
    .digest("hex");
}

function earliestIso(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return Date.parse(left) <= Date.parse(right) ? left : right;
}

function latestIso(left, right) {
  if (!left) return right || null;
  if (!right) return left;
  return Date.parse(left) >= Date.parse(right) ? left : right;
}

export function mergeUsageSnapshots(previous, incoming) {
  if (!previous) return { ...incoming };
  if (!incoming) return { ...previous };
  if (
    previous.source !== incoming.source ||
    previous.eventId !== incoming.eventId
  ) {
    throw new Error("不能合并不同会话的用量快照");
  }

  const previousTotal = numberValue(previous.totalTokens);
  const incomingTotal = numberValue(incoming.totalTokens);
  const previousEndedAt = Date.parse(previous.endedAt || previous.startedAt || "");
  const incomingEndedAt = Date.parse(incoming.endedAt || incoming.startedAt || "");
  const useIncoming =
    incomingTotal > previousTotal ||
    (incomingTotal === previousTotal && incomingEndedAt > previousEndedAt);
  const winner = useIncoming ? incoming : previous;

  return {
    ...winner,
    startedAt: earliestIso(previous.startedAt, incoming.startedAt),
    endedAt: latestIso(previous.endedAt, incoming.endedAt),
    collectorVersion: VERSION,
  };
}

function usageSnapshotChanged(previous, next) {
  return JSON.stringify(previous || null) !== JSON.stringify(next || null);
}

const personalReaders = [
  [readNativeJson, ["Gemini CLI", "WorkBuddy", "CodeBuddy", "OpenClaw", "pi", "Cola"]],
  [readNativeSqlite, ["OpenCode", "DeepSeek Harness", "Devin"]],
  [readPersonalAntigravity, ["Antigravity"]],
];
const personalTools = new Set(personalReaders.flatMap(([, names]) => names));

// Keep only counters and model identifiers. Session IDs, paths and messages stay local.
export async function personalDailyUsage(homeDir, previous = new Map(), now = Date.now()) {
  const buckets = new Map();
  const failed = new Set();
  // Local diagnostics only. Never persist paths, conversation identifiers or errors.
  const antigravityIssues = {};
  let pendingArchives = 0;
  function onIssue(source, reason) {
    const key = source + "." + reason;
    antigravityIssues[key] = (antigravityIssues[key] || 0) + 1;
  }
  let files = 0;
  for (const [read, sources] of personalReaders) {
    const emit = (row) => {
      if (!sources.includes(row.source)) throw new Error("Unknown local source");
      const { source, startedAt, inputTokens, outputTokens, cacheReadTokens = 0,
        cacheWriteTokens = 0, reasoningTokens = 0 } = row;
      const time = Date.parse(startedAt);
      if (!Number.isFinite(time) || time > now || time < Date.UTC(2020, 0) ||
          ![inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens,
            inputTokens + outputTokens].every(n => Number.isSafeInteger(n) && n >= 0)) {
        if (source === "Antigravity") onIssue("usage", "invalidCountersOrTime");
        failed.add(source);
        return;
      }
      const model = typeof row.model === "string" && /^[a-z0-9_. :/()+-]{1,96}$/i.test(row.model) &&
        !/(^|[ :])(\/|[a-z]:\/|\.{1,2}\/)|\/\/|\.(?:jsonl?|sqlite|pem)\b|\b(?:sk-|AIza|Bearer )/i.test(row.model)
        ? row.model.trim() || "unknown" : "unknown";
      const readCount = Math.min(cacheReadTokens, inputTokens);
      const writeCount = Math.min(cacheWriteTokens, inputTokens - readCount);
      addDailyUsage(buckets, { source, model, provider: inferProvider(model), sessionId: "native-personal-v1" },
        new Date(time).toISOString(), { inputTokens, outputTokens,
          cacheReadTokens: readCount, cacheWriteTokens: writeCount, cacheWrite5mTokens: writeCount,
          cacheWrite1hTokens: 0, reasoningTokens: Math.min(reasoningTokens, outputTokens),
          totalTokens: inputTokens + outputTokens });
    };
    try {
      const result = await read({ homeDir, now, emit, ...(read === readPersonalAntigravity ? { onIssue } : {}) });
      files += result.files;
      if (read === readPersonalAntigravity) pendingArchives = result.pendingArchives || 0;
      for (const name of result.failedSources) failed.add(sources.includes(name) ? name : sources[0]);
    } catch {
      if (read === readPersonalAntigravity) onIssue("usage", "scanFailed");
      for (const source of sources) failed.add(source);
    }
  }
  const events = new Map();
  for (const [id, event] of previous) if (personalTools.has(event.source)) events.set(id, event);
  for (const event of finalizeDailyEvents(buckets)) {
    const id = sessionStateKey(event);
    events.set(id, mergeUsageSnapshots(events.get(id), event));
  }
  return { events: [...events.values()], files, failedSources: [...failed].sort(),
    ...(pendingArchives ? { pendingArchives } : {}),
    ...(Object.keys(antigravityIssues).length ? { antigravityIssues } : {}) };
}

async function scanUsage({ ignoreState = false, personal = false, binding = "" } = {}) {
  const previousState = ignoreState
    ? { files: {} }
    : await readJson(STATE_PATH, { files: {} });
  const mustRebuild =
    ignoreState ||
    (binding && previousState.binding !== binding) ||
    previousState.stateVersion !== STATE_VERSION ||
    previousState.pricingVersion !== PRICING_VERSION;
  const nextFiles = {};
  const previousSessions =
    !mustRebuild &&
    previousState.sessions &&
    typeof previousState.sessions === "object"
      ? previousState.sessions
      : {};
  const sessions = new Map(
    Object.entries(previousSessions).filter(
      ([key, event]) =>
        /^[a-f0-9]{64}$/.test(key) &&
        event &&
        typeof event === "object" &&
        typeof event.eventId === "string",
    ),
  );
  const changedSessionKeys = new Set();
  let logFiles = 0;
  let parsedFiles = 0;
  const hermesLogFiles = await listHermesLogFiles();
  const hermesDatabaseFiles = [
    path.join(HOME_DIR, ".hermes", "state.db"),
    ...(await listFilesMatching(
      path.join(HOME_DIR, ".hermes", "profiles"),
      (name) => name === "state.db",
    )),
  ].filter((filePath, index, files) =>
    existsSync(filePath) && files.indexOf(filePath) === index,
  );
  const sources = [
    {
      id: "codex",
      kind: "codex",
      root: path.join(HOME_DIR, ".codex", "sessions"),
      matches: (name) => CODEX_LOG_SUFFIX.test(name),
    },
    {
      id: "codex-archived",
      kind: "codex",
      root: path.join(HOME_DIR, ".codex", "archived_sessions"),
      matches: (name) => CODEX_LOG_SUFFIX.test(name),
    },
    {
      id: "claude",
      kind: "claude",
      root: path.join(HOME_DIR, ".claude", "projects"),
      matches: (name) => name.endsWith(".jsonl"),
    },
    {
      id: "hermes-log",
      kind: "hermes-log",
      root: path.join(HOME_DIR, ".hermes"),
      files: hermesLogFiles,
    },
    {
      id: "hermes-db",
      kind: "hermes-db",
      root: path.join(HOME_DIR, ".hermes"),
      files: hermesDatabaseFiles,
    },
  ];

  let filesChanged = mustRebuild;
  let codexCompressedFiles = 0;
  const codexSignatures = new Map();
  for (const source of sources) {
    source.files ||= await listFilesMatching(source.root, source.matches);
    logFiles += source.files.length;
    for (const filePath of source.files) {
      const signature = await fileSignature(filePath);
      if (source.kind === "codex") {
        codexSignatures.set(filePath, signature);
        if (filePath.endsWith(CODEX_COMPRESSED_SUFFIX)) codexCompressedFiles += 1;
      }
      const stateKey = stateFileKey(source.id, source.root, filePath);
      nextFiles[stateKey] = signature;
      if (previousState.files?.[stateKey] !== signature) {
        filesChanged = true;
      }
    }
  }
  const previousFileKeys = Object.keys(previousState.files || {});
  if (previousFileKeys.some((stateKey) => !Object.hasOwn(nextFiles, stateKey))) {
    filesChanged = true;
  }
  if (codexCompressedFiles > 0) requireZstdSupport();
  if (!codexSignatures.size && previousFileKeys.some((key) => /^codex(?:-archived)?:/.test(key))) {
    throw new Error("本次未找到上次同步的 Codex 日志，暂缓完整校正");
  }

  if (!filesChanged && !personal) {
    return {
      events: [],
      needsReconcile: false,
      nextFiles,
      sessions: Object.fromEntries(sessions),
      logFiles,
      parsedFiles,
      codexCompressedFiles,
    };
  }

  const dailyEvents = filesChanged ? await buildDailyUsageEvents({
    codexFiles: [...codexSignatures.keys()],
    claudeFiles: sources
      .filter((source) => source.kind === "claude")
      .flatMap((source) => source.files),
    hermesLogFiles,
    hermesDatabaseFiles,
  }) : [...sessions.values()].filter(event => !personalTools.has(event.source));
  let coverage;
  if (personal) {
    const extra = await personalDailyUsage(HOME_DIR, sessions);
    dailyEvents.push(...extra.events);
    const tokens = {};
    for (const event of dailyEvents) tokens[event.source] = (tokens[event.source] || 0) + event.totalTokens;
    const { events: _events, ...diagnostics } = extra;
    coverage = { ...diagnostics, tokens, historyComplete: !extra.pendingArchives && !extra.failedSources.length };
  }
  // Codex can archive a live rollout during the scan. Retry before sending
  // any snapshot that could have missed the replacement.
  for (const [filePath, signature] of codexSignatures) {
    const current = await fileSignature(filePath);
    if (current !== signature && (
      filePath.endsWith(CODEX_COMPRESSED_SUFFIX) ||
      Number(current.split(":")[0]) <= Number(signature.split(":")[0])
    )) {
      throw new Error("扫描期间 Codex 日志发生变化，暂缓完整校正");
    }
  }
  parsedFiles = logFiles;
  const nextSessions = new Map();
  for (const event of dailyEvents) {
    const key = sessionStateKey(event);
    nextSessions.set(key, event);
    if (mustRebuild || usageSnapshotChanged(sessions.get(key), event)) {
      changedSessionKeys.add(key);
    }
  }
  return {
    events: dailyEvents,
    coverage,
    changedEvents: changedSessionKeys.size,
    needsReconcile: filesChanged || changedSessionKeys.size > 0,
    nextFiles,
    sessions: Object.fromEntries(nextSessions),
    logFiles,
    parsedFiles,
    codexCompressedFiles,
  };
}

function optionValue(args, name, fallback = "") {
  const index = args.indexOf(name);
  return index >= 0 && typeof args[index + 1] === "string"
    ? args[index + 1]
    : fallback;
}

async function fetchJson(
  url,
  init,
  { timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS, attempts = 3 } = {},
) {
  if (!ALLOWED_NETWORK_URLS.has(url)) {
    throw new Error("网络目标不在词元用量固定白名单中");
  }
  let lastError = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        redirect: "error",
        signal: controller.signal,
      });
      const payload = await response.json();
      if (!response.ok || payload.ok !== true) {
        const message =
          payload?.error?.message || `服务返回 HTTP ${response.status}`;
        throw new Error(message);
      }
      return payload.data;
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * 2 ** attempt),
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError || new Error("网络请求失败");
}

async function requestedAntigravityOptions(args, { repair = false } = {}) {
  const selectedSource = optionValue(args, "--antigravity-t3-profile");
  const scope = selectedSource === "default" ? "default" : undefined;
  const t3Profile = scope ? "" : selectedSource;
  const only = args.includes("--antigravity-only");
  const disabled = args.includes("--no-antigravity");
  const enabled = repair || Boolean(selectedSource) || only || args.includes("--antigravity");
  if (disabled && (enabled || args.includes("--antigravity-since"))) {
    throw new Error("Use --no-antigravity on its own to turn off Antigravity for this pairing.");
  }
  if (args.includes("--antigravity-t3-profile") && !scope) {
    if (!/^[a-f0-9]{64}$/.test(t3Profile) ||
        !(await listAntigravityT3Profiles(HOME_DIR)).includes(t3Profile)) {
      throw new Error("Antigravity T3 instance not found. Use token-usage antigravity-profiles to list local instance IDs.");
    }
  }
  const requestedStart = optionValue(args, "--antigravity-since");
  const startTime = Date.parse(requestedStart);
  if (args.includes("--antigravity-since") &&
      (!enabled || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(requestedStart) ||
        !Number.isFinite(startTime) || startTime > Date.now())) {
    throw new Error("Enable Antigravity and provide a past ISO timestamp with a time zone, e.g. 2026-12-04T20:03:37+08:00.");
  }
  return { enabled, disabled, only, scope, t3Profile, since: requestedStart ? new Date(startTime).toISOString() : "" };
}

function isPaired(config) {
  return typeof config?.deviceToken === "string" && Boolean(config.deviceToken) &&
    typeof config.deviceId === "string" && Boolean(config.deviceId);
}

function resolveAntigravityOptions(requested, prior = {}) {
  const enabled = !requested.disabled && (requested.enabled || prior.antigravity === true);
  const only = requested.only || prior.antigravityOnly === true;
  const scope = requested.scope || (requested.t3Profile ? undefined : prior.antigravityScope);
  const t3Profile = scope === "default" ? "" : (requested.t3Profile || prior.antigravityT3Profile);
  const since = requested.since || prior.antigravitySince;
  return {
    antigravity: enabled,
    ...(only ? { antigravityOnly: true } : {}),
    ...(t3Profile ? { antigravityT3Profile: t3Profile } : {}),
    ...(scope === "default" ? { antigravityScope: scope } : {}),
    ...(since ? { antigravitySince: since } : {}),
  };
}

async function pair(args) {
  const code = optionValue(args, "--code", args[0] || "");
  if (!code || code.startsWith("--")) throw new Error("Pairing code required. Use --code ABCD-EFGH.");
  const requested = await requestedAntigravityOptions(args);
  const existing = await readJson(CONFIG_PATH, null);
  const deviceId =
    typeof existing?.deviceId === "string" ? existing.deviceId : randomUUID();
  const data = await fetchJson(PAIR_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(isPaired(existing) ? { Authorization: `Bearer ${existing.deviceToken}` } : {}),
    },
    body: JSON.stringify({
      pairCode: code,
      deviceId,
      deviceName: hostname(),
      platform: `${platform()}-${arch()}`,
      collectorVersion: VERSION,
    }),
  });
  if (typeof data?.deviceToken !== "string" || !data.deviceToken) {
    throw new Error("Pairing response did not include a device token.");
  }
  const prior = data.sameAccount === true && isPaired(existing) ? existing : undefined;
  // Explicit T3-only pairing is the established default for a new device binding.
  if (!prior && requested.t3Profile) requested.only = true;
  await replacePrivateJson(CONFIG_PATH, {
    deviceId,
    deviceToken: data.deviceToken,
    pairedAt: new Date().toISOString(),
    ...resolveAntigravityOptions(requested, prior),
    ...(args.includes("--personal") || prior?.personalSources ? { personalSources: true } : {}),
  });
  console.log(`配对成功：${hostname()} (${platform()}-${arch()})`);
}

async function enableAntigravity(args) {
  const existing = await readJson(CONFIG_PATH, null);
  if (!isPaired(existing)) {
    throw new Error("No existing device pairing found. Pair this device from the LexMet website first.");
  }
  const requested = await requestedAntigravityOptions(args, { repair: true });
  if (args.includes("--check")) return;
  const updated = { ...existing, ...resolveAntigravityOptions(requested, existing) };
  if (requested.scope === "default") delete updated.antigravityT3Profile;
  if (requested.t3Profile) delete updated.antigravityScope;
  if (JSON.stringify(updated) !== JSON.stringify(existing)) {
    const backup = `${CONFIG_PATH}.before-antigravity-repair`;
    await replacePrivateJson(backup, existing);
    await replacePrivateJson(CONFIG_PATH, updated);
  }
  console.log("Antigravity collection is enabled for the existing device pairing.");
  printAntigravityScope(updated);
}

async function chooseRepairSource(args) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || args.includes("--antigravity-t3-profile")) return args;
  const config = await readJson(CONFIG_PATH, {});
  if (config.antigravityT3Profile || config.antigravityScope === "default") return args;
  const { hasDefault, profiles, required } = await antigravitySourceSelection(HOME_DIR);
  if (!required) return args;
  const choices = profiles.map((id, index) => ({ id, name: `T3 ${index + 1} (${id.slice(0, 8)}...)` }));
  if (hasDefault) choices.unshift({ id: "default", name: "Desktop or CLI" });
  console.log("Select which Antigravity account to collect on this device.");
  choices.forEach(({ name }, index) => console.log(`  ${index + 1}. ${name}`));
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await input.question("Enter a number or press Enter to skip: ")).trim();
    const choice = /^\d+$/.test(answer) ? choices[Number(answer) - 1] : undefined;
    return choice ? [...args, "--antigravity-t3-profile", choice.id] : args;
  } finally {
    input.close();
  }
}

async function uploadEvents(config, events) {
  let accepted = 0;
  const totalBatches = Math.ceil(events.length / UPLOAD_BATCH_SIZE);
  for (let index = 0; index < events.length; index += UPLOAD_BATCH_SIZE) {
    const batch = events.slice(index, index + UPLOAD_BATCH_SIZE);
    const batchNumber = Math.floor(index / UPLOAD_BATCH_SIZE) + 1;
    const data = await fetchJson(
      UPLOAD_URL,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.deviceToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ events: batch }),
      },
      {
        timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
        // An aborted HTTP request may still be finishing on the server.
        // The next scheduled run safely retries snapshots without overlap.
        attempts: 1,
      },
    );
    accepted += numberValue(data.accepted);
    console.log(
      `上传进度：${batchNumber}/${totalBatches} 批，服务端已确认 ${accepted} 条日记录`,
    );
  }
  return accepted;
}

async function sendHeartbeat(config, { antigravityStatus, antigravityScannedAt, antigravityQuota }) {
  return fetchJson(
    HEARTBEAT_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.deviceToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        collectorVersion: VERSION,
        antigravityStatus,
        ...(antigravityScannedAt ? { antigravityScannedAt } : {}),
        ...(antigravityQuota ? { antigravityQuota } : {}),
      }),
    },
    {
      timeoutMs: 10_000,
      attempts: 1,
    },
  );
}

async function reconcileEvents(config, events) {
  const serializedEvents = JSON.stringify(events);
  const manifestHash = createHash("sha256")
    .update(serializedEvents, "utf8")
    .digest("hex");
  const requestBody = JSON.stringify({
    manifest: {
      schemaVersion: 1,
      eventCount: events.length,
      verifyReadback: true,
      retainHistory: true,
      sha256: manifestHash,
      collectorVersion: VERSION,
      pricingVersion: PRICING_VERSION,
    },
    ...(Buffer.byteLength(serializedEvents) > 850 * 1024
      ? { eventsGzip: gzipSync(serializedEvents).toString("base64") } : {events}),
  });
  if (Buffer.byteLength(requestBody) > 900 * 1024) {
    throw new Error(
      "本机日记录超过安全同步上限，请升级采集器后重试",
    );
  }
  const data = await fetchJson(
    RECONCILE_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.deviceToken}`,
        "Content-Type": "application/json",
      },
      body: requestBody,
    },
    {
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
      attempts: 1,
    },
  );
  if (data.accepted !== events.length || data.manifestHash !== manifestHash ||
      data.verifiedTokens !== events.reduce((sum, e) => sum + e.totalTokens, 0)) {
    throw new Error("个人用量回执与本机不一致，已保留上次进度");
  }
  console.log(
    `权威校正完成：保留 ${numberValue(data.accepted)} 条，清理 ${numberValue(data.deleted)} 条旧记录，重建 ${numberValue(data.affectedDates)} 天`,
  );
  return data;
}

function antigravityUploadEvent(event) {
  const price = estimateApiCost(event);
  return {
    ...event,
    pricingTier: price?.longContext ? "long_context" : "standard",
    estimatedCostMicros: price?.estimatedCostMicros || 0,
    currency: "USD",
    pricingVersion: price?.pricingVersion || "not_calculated",
    confidence: "local_structured",
    collectorVersion: VERSION,
  };
}

function antigravityCoverageStart(now, configuredSince, memberSince) {
  const retainedSince = now.getTime() - ANTIGRAVITY_RETENTION_DAYS * 86_400_000;
  // A current, authenticated membership supplies its own history floor.
  // Without it, retain the previous local-only upload window.
  const floor = memberSince ? Date.parse(memberSince) : retainedSince;
  return new Date(Math.max(floor, configuredSince ? Date.parse(configuredSince) : floor)).toISOString();
}

function antigravityStatus(state, now, scan, accepted = 0, coverageSince) {
  const counts = Object.fromEntries(ANTIGRAVITY_STATUS_COUNTS
    .filter((key) => Number.isSafeInteger(scan?.[key]) && scan[key] >= 0)
    .map((key) => [key, scan[key]]));
  return {
    state,
    observedAt: now.toISOString(),
    ...counts,
    accepted,
    ...(coverageSince ? { coverageSince } : {}),
  };
}

function addTodayAntigravityUsage(status, now, records) {
  const todayDate = dateInShanghai(now.toISOString());
  const today = records.filter(({ startedAt }) => dateInShanghai(startedAt) === todayDate);
  const todayTokens = today.reduce((total, event) => total + event.totalTokens, 0);
  if (Number.isSafeInteger(todayTokens)) {
    Object.assign(status, { todayDate, todayTokens, todayResponses: today.length });
  }
}

function printAntigravityStatus(status, { warn = false } = {}) {
  const counts = ANTIGRAVITY_STATUS_COUNTS
    .filter((key) => Object.hasOwn(status, key))
    .map((key) => `${key}=${status[key]}`);
  console.log(`Antigravity status: ${[status.state, ...counts, `accepted=${status.accepted}`].join(" ")}`);
  if (warn && Object.hasOwn(ANTIGRAVITY_INCOMPLETE_MESSAGES, status.state)) {
    console.warn(ANTIGRAVITY_INCOMPLETE_MESSAGES[status.state]);
  }
}

async function antigravityRequest(config, payload, url = ANTIGRAVITY_UPLOAD_URL) {
  return fetchJson(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + config.deviceToken, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }, { timeoutMs: url === HEARTBEAT_URL ? 10_000 : UPLOAD_REQUEST_TIMEOUT_MS, attempts: 1 });
}

// Compare each authorized response, including entries in the local ACK cache.
// A different value is not an instruction to overwrite the other device's record.
async function verifyAntigravityLedger(config, records) {
  const missing = new Set();
  const conflicts = new Set();
  for (let i = 0; i < records.length; i += 500) {
    const verify = records.slice(i, i + 500).map((e) => ({
      eventId: e.eventId, digest: createHash("sha256").update(JSON.stringify([
        e.startedAt, e.model, e.inputTokens, e.outputTokens, e.cacheReadTokens, e.cacheWriteTokens,
        e.reasoningTokens, e.totalTokens,
      ])).digest("hex"),
    }));
    const result = await antigravityRequest(config, { verify });
    const ids = new Set(verify.map((item) => item.eventId));
    if (result?.checked !== verify.length || !Array.isArray(result.missing) || !Array.isArray(result.conflicts) ||
        ![...result.missing, ...result.conflicts].every((id) => ids.delete(id))) {
      throw new Error("Invalid Antigravity ledger receipt.");
    }
    for (const id of result.missing) missing.add(id);
    for (const id of result.conflicts) conflicts.add(id);
  }
  return { missing, conflicts };
}

async function syncAntigravity(config) {
  const now = new Date();
  if (config.antigravity !== true) {
    return { status: antigravityStatus("disabled", now), scannedAt: null, quotaInScope: false };
  }
  const combined = config.antigravityScope === "t3+cli";
  const verify = () => verifyCombinedLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash);
  const blocked = (accountCheck) => ({
    status: { ...antigravityStatus("partial", now), ...(accountCheck ? { accountCheck } : {}) },
    scannedAt: null, quotaInScope: false,
  });
  const guardPath = path.join(DATA_DIR, "antigravity-account-guard.json");
  const hold = async (bindingId, reason) => {
    await replacePrivateJson(guardPath, { deviceId: config.deviceId, paused: true });
    return blocked({ bindingId, state: "mismatch", ...(reason ? { reason } : {}) });
  };
  const preflight = (reply) => antigravityRequest(config, {
    collectorVersion: VERSION, requestAccountCheck: true, accountMatchVersion: 1,
    ...(reply ? { accountMatch: reply } : {}),
  }, HEARTBEAT_URL).catch(() => null);
  let settings = await preflight();
  if (!asObject(settings)) return blocked();
  const offer = settings.accountMatch;
  if (offer != null) {
    if (settings.accountCheck || combined) return blocked();
    const result = await matchFamilyRoster(HOME_DIR, config.antigravityT3Profile, config.antigravityScope, offer);
    if (!result) return blocked();
    if (result.state === "outside") return hold(offer.id, "outside");
    if (!result.reply) return blocked({ bindingId: offer.id, state: "unavailable" });
    settings = await preflight(result.reply);
    if (settings?.matchConflict) return hold(offer.id, "conflict");
    if (settings?.accountCheck?.requireMatch !== true || settings.accountMatch) return blocked();
  }
  const binding = settings.accountCheck;
  if (binding != null && (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(binding.bindingId) ||
      !/^[a-f0-9]{64}$/.test(binding.expectedDigest))) return blocked();
  const checkLogin = () => compareFamilyLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityScope, binding);
  const first = binding ? await checkLogin() : null;
  if (first === "mismatch") return hold(binding.bindingId);
  const unverified = () => blocked(binding ? { bindingId: binding.bindingId, state: "unavailable" } : null);
  if (binding?.requireMatch && first !== "matched") return unverified();
  if (combined && !await verify().then(() => true, () => false)) return unverified();
  const useLedger = settings.ledgerVersion === 1;
  const memberSince = useLedger ? settings.ledgerSince : undefined;
  if (memberSince !== undefined && (typeof memberSince !== "string" ||
      !Number.isFinite(Date.parse(memberSince)) || Date.parse(memberSince) > now.getTime())) return blocked();
  let scan, coverageSince;
  try {
    coverageSince = antigravityCoverageStart(now, config.antigravitySince, memberSince);
    scan = await readAntigravityUsage({
      homeDir: HOME_DIR, now, since: coverageSince, t3Profile: config.antigravityT3Profile, scope: config.antigravityScope,
    });
  } catch {
    return blocked();
  }
  if (combined && (!scan.complete || !await verify().then(() => true, () => false))) return unverified();
  const last = binding ? await checkLogin() : null;
  if (last === "mismatch") return hold(binding.bindingId);
  if (binding?.requireMatch && last !== "matched") return unverified();
  const accountCheck = binding ? {
    bindingId: binding.bindingId, state: first === "matched" && last === "matched" ? "matched" : "unavailable",
  } : null;
  // After a known mismatch, keep the ambiguous interval out of future backfills,
  // even on restart. Report the shortened coverage; never delete cloud history.
  let guard;
  try {
    guard = JSON.parse(await readFile(guardPath, "utf8"));
    if (typeof guard?.deviceId !== "string" || (!guard.paused && !Number.isFinite(Date.parse(guard.since)))) return blocked();
  } catch (error) {
    if (error.code !== "ENOENT") return blocked();
  }
  if (guard && guard.deviceId === config.deviceId) {
    if (guard.paused) {
      if (binding && accountCheck.state !== "matched") return blocked(accountCheck);
      coverageSince = now.toISOString();
      await replacePrivateJson(guardPath, { deviceId: config.deviceId, since: coverageSince });
    } else if (guard.since > coverageSince) coverageSince = guard.since;
  }
  const context = { scope: scan.scope, ...(accountCheck ? { accountCheck } : {}),
    ...(memberSince ? { historySince: memberSince } : {}) };
  let ledger;
  let state = scan.state;
  const profileResolved = state !== "profile_required";
  const coverageMeasured = profileResolved && scan.supportedFiles > 0;
  const quotaInScope = profileResolved && (!accountCheck || accountCheck.state === "matched") &&
    (Boolean(config.antigravityT3Profile) || scan.scope === "default");
  const scopedRecords = profileResolved ? scan.events.filter(({ startedAt }) => startedAt >= coverageSince) : [];
  let accepted = 0;
  if (scopedRecords.length > 0 || state === "complete") {
    const stored = asObject(await readJson(ANTIGRAVITY_STATE_PATH, {})) || {};
    const samePairing = stored.deviceId === config.deviceId && stored.pairedAt === config.pairedAt;
    const before = samePairing ? asObject(stored.events) || {} : {};
    const observed = {};
    const confirmed = { ...before };
    let repaired = 0;
    let conflicts = 0;
    try {
      // Read back each page before moving on. A retry after an interrupted
      // migration consults durable cloud rows even when the local ACK is stale.
      for (let offset = 0; offset < scopedRecords.length; offset += 500) {
        const page = scopedRecords.slice(offset, offset + 500);
        const audit = useLedger ? await verifyAntigravityLedger(config, page) : null;
        const changes = [];
        for (const record of page) {
          const event = antigravityUploadEvent(record);
          const digest = createHash("sha256").update(JSON.stringify(event)).digest("hex");
          observed[event.eventId] = digest;
          if (audit) {
            if (audit.conflicts.has(event.eventId)) continue;
            if (!audit.missing.has(event.eventId)) {
              confirmed[event.eventId] = digest;
              continue;
            }
          } else if (before[event.eventId] === digest) continue;
          changes.push(event);
        }
        for (let index = 0; index < changes.length; index += ANTIGRAVITY_UPLOAD_BATCH_SIZE) {
          const events = changes.slice(index, index + ANTIGRAVITY_UPLOAD_BATCH_SIZE);
          const data = await antigravityRequest(config, { events, ...context });
          const totalTokens = events.reduce((sum, event) => sum + event.totalTokens, 0);
          if (data?.accepted !== events.length ||
              (Object.hasOwn(data, "uniqueResponses") && data.uniqueResponses !== events.length) ||
              (Object.hasOwn(data, "totalTokens") && data.totalTokens !== totalTokens)) {
            throw new Error("Antigravity batch receipt does not match the submitted calls.");
          }
          accepted += data.accepted;
          if (!audit) for (const event of events) confirmed[event.eventId] = observed[event.eventId];
        }
        if (audit) {
          const after = await verifyAntigravityLedger(config, changes);
          if (after.missing.size) throw new Error("Antigravity ledger readback incomplete.");
          conflicts += audit.conflicts.size + after.conflicts.size;
          for (const { eventId } of changes) {
            if (after.conflicts.has(eventId)) continue;
            if (before[eventId]) repaired++;
            confirmed[eventId] = observed[eventId];
          }
        }
      }
      if (useLedger) {
        if (conflicts) state = "partial";
        ledger = { since: coverageSince, checked: scopedRecords.length, repaired, conflicts };
      }
    } catch {
      state = "upload_failed";
    }
    // Preserve earlier receipts across a failed batch. Prune absent records only after full coverage.
    const next = state === "complete" ? observed : confirmed;
    if (accepted || Object.keys(next).length !== Object.keys(before).length) {
      try {
        await replacePrivateJson(ANTIGRAVITY_STATE_PATH, {
          deviceId: config.deviceId, pairedAt: config.pairedAt, events: next,
        });
      } catch {
        console.warn("Antigravity acknowledgment cache could not be saved. The next scheduled run will retry.");
      }
    }
  }
  const status = antigravityStatus(state, now, scan, accepted, coverageMeasured ? coverageSince : undefined);
  if (state !== "upload_failed" && (state === "complete" || scopedRecords.length > 0)) {
    addTodayAntigravityUsage(status, now, scopedRecords);
  }
  if (ledger) status.ledger = ledger;
  Object.assign(status, context);
  if (combined) status.sourceFiles = scan.sourceFiles;
  return {
    status, scannedAt: state === "complete" ? status.observedAt : null, quotaInScope,
    // Keep the challenge in memory only. Re-check after the separate quota probe.
    confirmQuota: binding && quotaInScope ? checkLogin : null,
  };
}

async function runPairedUsage(args) {
  const config = await readJson(CONFIG_PATH, null);
  if (!config?.deviceToken) {
    throw new Error("设备尚未配对，请先登录词元用量官网生成配对码");
  }
  const pinned = config.antigravityScope === "t3+cli" || Object.hasOwn(config, "antigravityAccountHash");
  if (pinned && (config.antigravityScope !== "t3+cli" || config.antigravityOnly !== true ||
      config.antigravity !== true || !config.antigravityT3Profile || !config.antigravityAccountHash)) {
    throw new Error("Incomplete pinned account settings. Upload blocked.");
  }
  const startedAt = new Date().toISOString();
  let heartbeatAt = null;
  let heartbeatError = null;
  let agyStatus = { state: "error" }, antigravityScannedAt, antigravityQuota;
  try {
    const antigravity = await syncAntigravity(config);
    const { quotaInScope } = antigravity;
    agyStatus = antigravity.status;
    antigravityScannedAt = antigravity.scannedAt;
    printAntigravityStatus(agyStatus, { warn: true });
    antigravityQuota = quotaInScope
      ? await readAntigravityQuota(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash).catch(() => null)
      : null;
    if (antigravityQuota && antigravity.confirmQuota && await antigravity.confirmQuota() !== "matched") {
      antigravityQuota = null;
    }
    if (pinned && quotaInScope) {
      await verifyCombinedLogin(HOME_DIR, config.antigravityT3Profile, config.antigravityAccountHash);
      if (!antigravityQuota) throw new Error("Verified Google quota unavailable. Heartbeat blocked.");
    }
    try {
      const heartbeat = await sendHeartbeat(config, { antigravityStatus: agyStatus, antigravityScannedAt, antigravityQuota });
      heartbeatAt = heartbeat?.lastSeenAt || new Date().toISOString();
    } catch (error) {
      heartbeatError = String(error && error.message ? error.message : error).slice(
        0,
        240,
      );
      console.warn(`设备心跳暂时失败，继续检查用量：${heartbeatError}`);
    }
  } catch (error) {
    if (!config.personalSources) throw error;
    heartbeatError = "家庭账号或额度校验失败，未更新家庭心跳";
    console.warn(heartbeatError);
  }
  let scan = null;
  let usageError = null;
  let accepted = 0;
  let deleted = 0;
  if (!config.antigravityOnly || config.personalSources === true) {
    try {
      const binding = createHash("sha256").update(config.deviceToken).digest("hex");
      scan = await scanUsage({ personal: config.personalSources === true, binding });
      printPersonalCoverage(scan.coverage);
      if (scan.needsReconcile) {
        const result = await reconcileEvents(config, scan.events);
        accepted = numberValue(result.accepted);
        deleted = numberValue(result.deleted);
      }
      await replacePrivateJson(STATE_PATH, {
        binding,
        files: scan.nextFiles,
        sessions: scan.sessions,
        stateVersion: STATE_VERSION,
        pricingVersion: PRICING_VERSION,
        updatedAt: new Date().toISOString(),
      });
      console.log(scan.needsReconcile
        ? `常规用量已同步，校正 ${accepted} 条日记录`
        : "常规用量没有新增或变化的会话");
    } catch (error) {
      usageError = String(error?.message || error).slice(0, 240);
      console.warn(`常规用量暂时无法同步，下次运行将重试：${usageError}`);
    }
  }
  const agyComplete = agyStatus.state === "disabled" || agyStatus.state === "complete";
  const ok = agyComplete && Boolean(heartbeatAt) && !usageError && !scan?.coverage?.failedSources.length;
  await replacePrivateJson(STATUS_PATH, {
    ok,
    startedAt,
    completedAt: new Date().toISOString(),
    heartbeatAt,
    heartbeatOk: Boolean(heartbeatAt),
    heartbeatError,
    usageError,
    personal: scan?.coverage,
    scannedChanges: scan?.needsReconcile ? scan.events.length : 0,
    accepted,
    deleted,
    antigravity: { ...agyStatus, scannedAt: antigravityScannedAt },
    ...(pinned ? { antigravityQuota } : {}),
  });
  if (usageError) process.exitCode = 1;
  else if ((pinned || args.includes("--verify-install")) && !ok) process.exitCode = 2;
}

function printPersonalCoverage(coverage) {
  if (coverage?.failedSources?.length) console.warn("部分个人来源待读取：" + coverage.failedSources.join("、"));
  if (coverage?.pendingArchives) {
    console.warn("Antigravity 有 " + coverage.pendingArchives +
      " 份旧档未找到可验证的计量。保留已有统计，每次同步自动复查。");
  }
}

async function previewRegularUsage(personal = false) {
  const scan = await scanUsage({ ignoreState: true, personal });
  printPersonalCoverage(scan.coverage);
  const totals = new Map();
  let totalTokens = 0;
  let cachedInputTokens = 0;
  let uncachedAndOutputTokens = 0;
  let estimatedCostMicros = 0;
  let unpricedRecords = 0;
  for (const event of scan.events) {
    totalTokens += event.totalTokens;
    cachedInputTokens += event.cacheReadTokens;
    uncachedAndOutputTokens += Math.max(
      0,
      event.inputTokens -
        event.cacheReadTokens -
        event.cacheWriteTokens +
        event.outputTokens,
    );
    estimatedCostMicros += event.estimatedCostMicros;
    if (event.pricingVersion === "not_calculated") {
      unpricedRecords += 1;
    }
    totals.set(
      event.source,
      (totals.get(event.source) || 0) + event.totalTokens,
    );
  }
  console.log(
    `扫描 ${scan.logFiles} 个日志分卷，生成 ${scan.events.length} 条去重日记录`,
  );
  if (scan.codexCompressedFiles > 0) {
    console.log(`其中 Codex 压缩分卷：${scan.codexCompressedFiles}`);
  }
  console.log(`总 Token（日记录累计）：${totalTokens.toLocaleString("zh-CN")}`);
  console.log(`其中缓存输入：${cachedInputTokens.toLocaleString("zh-CN")}`);
  console.log(
    `非缓存输入与输出：${uncachedAndOutputTokens.toLocaleString("zh-CN")}`,
  );
  for (const [source, tokens] of totals) {
    console.log(`${source}：${tokens.toLocaleString("zh-CN")}`);
  }
  console.log(
    `预估 API 价值：$${(estimatedCostMicros / 1_000_000).toFixed(2)}`,
  );
  if (unpricedRecords > 0) {
    console.log(`未定价日记录：${unpricedRecords}`);
  }
}

function printAntigravityScope(config) {
  console.log("个人多工具采集：" + (config?.personalSources ? "已开启" : "未开启"));
  const enabled = config?.antigravity === true;
  console.log(`Antigravity collection: ${enabled ? "enabled" : "disabled"}`);
  if (config?.antigravityOnly && !config.personalSources) console.log("Other usage sources: disabled");
  if (!enabled) return;
  const source = config.antigravityT3Profile ? "selected T3 instance" :
    config.antigravityScope === "default" ? "local desktop/CLI" : "local desktop/CLI or a single unambiguous T3 instance";
  console.log(`Antigravity source: ${source}`);
  console.log(`Antigravity upload window: family membership start, otherwise last ${ANTIGRAVITY_RETENTION_DAYS} days` +
    (config.antigravitySince ? `, at or after ${config.antigravitySince}` : ""));
}

async function preview(args) {
  if (args.includes("--personal")) return previewRegularUsage(true);
  const config = await readJson(CONFIG_PATH, {});
  const requested = await requestedAntigravityOptions(args);
  if (!config.antigravityOnly && !requested.only && !requested.t3Profile && !requested.scope) {
    await previewRegularUsage();
  }
  printAntigravityScope(config);
  const options = resolveAntigravityOptions(requested, config);
  if (options.antigravity) {
    const now = new Date();
    const coverageSince = antigravityCoverageStart(now, options.antigravitySince);
    const local = await readAntigravityUsage({
      homeDir: HOME_DIR, now, t3Profile: options.antigravityT3Profile, scope: options.antigravityScope,
    });
    const events = local.events.filter(({ startedAt }) => startedAt >= coverageSince);
    const tokens = events.reduce((sum, event) => sum + event.totalTokens, 0);
    console.log(`Antigravity preview since ${coverageSince}: ${events.length} calls, ${tokens.toLocaleString("en-US")} tokens`);
    printAntigravityStatus(antigravityStatus(local.state, now, local), { warn: true });
  }
  console.log("本次仅本地预览，没有上传数据。");
}

async function localNodeExecutables() {
  const win = process.platform === "win32";
  const nodeName = win ? "node.exe" : "node";
  const fixed = win
    ? [
        process.env.NVM_SYMLINK,
        process.env.FNM_MULTISHELL_PATH,
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, "nodejs"),
        process.env["ProgramFiles(x86)"] && path.join(process.env["ProgramFiles(x86)"], "nodejs"),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs", "nodejs"),
      ]
    : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/opt/local/bin", path.join(HOME_DIR, ".local", "bin")];
  const versionManagers = win
    ? [[process.env.NVM_HOME, []]]
    : [
        [path.join(process.env.NVM_DIR || path.join(HOME_DIR, ".nvm"), "versions", "node"), ["bin"]],
        [path.join(HOME_DIR, ".volta", "tools", "image", "node"), ["bin"]],
      ];
  for (const [root, suffix] of versionManagers) {
    if (!root) continue;
    const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
    const installed = entries.filter((entry) => entry.isDirectory() && /^v?\d/.test(entry.name));
    installed.sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }));
    fixed.push(...installed.map((entry) => path.join(root, entry.name, ...suffix)));
  }
  const candidates = [
    process.execPath,
    ...(process.env.PATH || "").split(path.delimiter)
      .concat(fixed)
      .filter((directory) => directory && path.isAbsolute(directory))
      .map((directory) => path.join(directory, nodeName)),
  ];
  return [...new Set(candidates)].filter(existsSync);
}

export function stableNodeExecutable(
  execPath = process.execPath,
  {
    platformName = process.platform,
    pathExists = existsSync,
    resolveRealPath = realpathSync,
  } = {},
) {
  if (platformName === "win32" || !execPath) return execPath;
  let realExec;
  try {
    realExec = resolveRealPath(execPath);
  } catch {
    return execPath;
  }
  const match =
    /^(\/opt\/homebrew|\/usr\/local|\/home\/linuxbrew\/\.linuxbrew)\/Cellar\/(node(?:@[^/]+)?)\/[^/]+\/bin\/node$/.exec(
      realExec,
    );
  if (!match) return execPath;
  const [, prefix, formula] = match;
  const candidates = [
    ...(formula === "node" ? [path.join(prefix, "bin", "node")] : []),
    path.join(prefix, "opt", formula, "bin", "node"),
  ];
  for (const candidate of candidates) {
    try {
      if (pathExists(candidate) && resolveRealPath(candidate) === realExec) {
        return candidate;
      }
    } catch {
      // Fall back to the next stable Homebrew link or the current executable path.
    }
  }
  return execPath;
}

async function resolveInstallerRuntime(args) {
  const config = await readJson(CONFIG_PATH, {});
  if (args.includes("--personal") || config.personalSources || (!args.includes("--no-antigravity") && (config.antigravity === true || args.includes("--antigravity")))) {
    for (const executable of await localNodeExecutables()) {
      const probe = spawnSync(executable, [process.argv[1], "probe-native-sqlite"], {
        encoding: "utf8", timeout: 5000, windowsHide: true,
      });
      const resolved = probe.stdout?.trim();
      if (probe.status === 0 && resolved && path.isAbsolute(resolved)) {
        console.log(resolved);
        return;
      }
    }
  }
  // The configured Node can still use an installed sqlite3, or report sqlite_unavailable.
  console.log(stableNodeExecutable());
}

async function probeNativeSqlite() {
  const runtime = await antigravitySqliteRuntime({ nativeOnly: true });
  if (runtime.mode === "node:sqlite") console.log(stableNodeExecutable());
  else process.exitCode = 1;
}

function xmlEscape(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function systemdQuote(value) {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("%", "%%")}"`;
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\"'\"'")}'`;
}

function windowsBatchValue(value) {
  return value.replaceAll("%", "%%");
}

export function windowsHiddenLauncherScript() {
  return [
    'var fso = new ActiveXObject("Scripting.FileSystemObject");',
    'var shell = new ActiveXObject("WScript.Shell");',
    "shell.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName);",
    String.raw`var exitCode = shell.Run('cmd.exe /d /v:off /c ".\\run.cmd"', 0, true);`,
    "WScript.Quit(exitCode);",
    "",
  ].join("\r\n");
}

export function windowsTaskCommand(launcherPath) {
  return `wscript.exe //B //NoLogo //E:JScript "${launcherPath}"`;
}

async function installManagementCommand() {
  const collectorPath = path.resolve(process.argv[1]);
  if (process.platform === "win32") {
    const directory = path.join(DATA_DIR, "app");
    await mkdir(directory, { recursive: true });
    const command = path.join(directory, "token-usage.cmd");
    const relative = path.relative(directory, collectorPath);
    const target = (path.isAbsolute(relative) ? "" : "%~dp0") + windowsBatchValue(relative);
    const shim = [
      "@echo off", "setlocal DisableDelayedExpansion", "chcp 65001 >nul",
      'set /p "_TOKEN_USAGE_NODE="<"%~dp0node-path"',
      `"%_TOKEN_USAGE_NODE%" "${target}" %*`,
      "exit /b %errorlevel%", "",
    ].join("\r\n");
    await writeFile(path.join(directory, "node-path"), `${process.execPath}\r\n`, "utf8");
    await writeFile(command, shim, "utf8");
    return command;
  }
  const command = path.join(HOME_DIR, ".local", "bin", "token-usage");
  await mkdir(path.dirname(command), { recursive: true });
  await writeFile(command, `#!/bin/sh\nexec ${shellQuote(stableNodeExecutable())} ${shellQuote(collectorPath)} "$@"\n`, { mode: 0o755 });
  await chmod(command, 0o755);
  return command;
}

function servicePaths() {
  if (process.platform === "darwin") {
    return {
      definition: path.join(
        HOME_DIR,
        "Library",
        "LaunchAgents",
        "com.selfroam.token-usage.plist",
      ),
      label: "com.selfroam.token-usage",
    };
  }
  if (process.platform === "linux") {
    const unitDir = path.join(HOME_DIR, ".config", "systemd", "user");
    return {
      definition: path.join(unitDir, "token-usage.service"),
      timer: path.join(unitDir, "token-usage.timer"),
      label: "token-usage.timer",
    };
  }
  return {
    definition: path.join(DATA_DIR, "run.cmd"),
    launcher: path.join(DATA_DIR, "run-hidden.js"),
    label: "TokenUsageCollector",
  };
}

async function installService() {
  const collectorPath = path.resolve(process.argv[1]);
  const nodePath = stableNodeExecutable();
  const paths = servicePaths();
  const config = await readJson(CONFIG_PATH, {});
  const sqlite = config.antigravity === true ? await antigravitySqliteRuntime() : null;
  const sqlitePath = sqlite?.mode === "sqlite3" ? sqlite.executable : null;
  const serviceEnvironment = Object.entries({
    ...(sqlitePath ? { TOKEN_USAGE_SQLITE_PATH: sqlitePath } : {}),
    ...(process.env.TOKEN_USAGE_HOME ? { TOKEN_USAGE_HOME: HOME_DIR } : {}),
    ...(process.env.TOKEN_USAGE_DATA_DIR ? { TOKEN_USAGE_DATA_DIR: DATA_DIR } : {}),
  });
  await mkdir(path.dirname(paths.definition), { recursive: true });

  if (process.platform === "darwin") {
    const environment = serviceEnvironment.length
      ? `<key>EnvironmentVariables</key>
  <dict>${serviceEnvironment.map(([name, value]) => `<key>${name}</key><string>${xmlEscape(value)}</string>`).join("")}</dict>`
      : "";
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${paths.label}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(nodePath)}</string>
    <string>${xmlEscape(collectorPath)}</string>
    <string>run</string>
    <string>--once</string>
  </array>
  ${environment}
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>
  <key>StandardOutPath</key><string>${xmlEscape(LOG_PATH)}</string>
  <key>StandardErrorPath</key><string>${xmlEscape(LOG_PATH)}</string>
</dict>
</plist>
`;
    await writeFile(paths.definition, plist, "utf8");
    spawnSync("launchctl", ["bootout", `gui/${process.getuid()}`, paths.definition]);
    execFileSync("launchctl", [
      "bootstrap",
      `gui/${process.getuid()}`,
      paths.definition,
    ]);
  } else if (process.platform === "linux") {
    const environment = serviceEnvironment
      .map(([name, value]) => `Environment=${systemdQuote(`${name}=${value}`)}\n`).join("");
    const service = `[Unit]
Description=Token Usage Collector

[Service]
Type=oneshot
${environment}ExecStart=${systemdQuote(nodePath)} ${systemdQuote(collectorPath)} run --once
`;
    const timer = `[Unit]
Description=Run Token Usage Collector every 1 hour

[Timer]
OnBootSec=2min
OnUnitActiveSec=1h
Persistent=true

[Install]
WantedBy=timers.target
`;
    await writeFile(paths.definition, service, "utf8");
    await writeFile(paths.timer, timer, "utf8");
    execFileSync("systemctl", ["--user", "daemon-reload"]);
    execFileSync("systemctl", ["--user", "enable", "token-usage.timer"]);
    execFileSync("systemctl", ["--user", "restart", "token-usage.timer"]);
  } else if (process.platform === "win32") {
    const wrapper = [
      "@echo off", "setlocal DisableDelayedExpansion", "chcp 65001 >nul",
      ...serviceEnvironment.map(([name, value]) => `set "${name}=${windowsBatchValue(value)}"`),
      `"${windowsBatchValue(nodePath)}" "${windowsBatchValue(collectorPath)}" run --once >> "${windowsBatchValue(LOG_PATH)}" 2>&1`,
      "exit /b %errorlevel%", "",
    ].join("\r\n");
    await writeFile(paths.definition, wrapper, "utf8");
    await writeFile(paths.launcher, windowsHiddenLauncherScript(), "ascii");
    const taskCommand = windowsTaskCommand(paths.launcher);
    execFileSync("schtasks", [
      "/Create",
      "/F",
      "/SC",
      "HOURLY",
      "/MO",
      "1",
      "/TN",
      paths.label,
      "/TR",
      taskCommand,
    ]);
  } else {
    throw new Error(`暂不支持 ${process.platform}`);
  }
  if (!serviceStatus()) throw new Error("Collector background task could not be verified.");
  console.log("Background task installed. The collector runs every 1 hour.");
}

async function finishInstall(repairArgs) {
  if (repairArgs) await enableAntigravity(repairArgs);
  const command = await installManagementCommand();
  try {
    await withRunLock(() => runPairedUsage(["--verify-install"]), { wait: true });
  } catch (error) {
    console.error(`Immediate sync failed: ${error.message}`);
    process.exitCode = 1;
  }
  try {
    await installService();
  } catch (error) {
    console.error(`Background task setup failed: ${error.message}`);
    process.exitCode = 1;
  }
  await status();
  console.log(`Management command: ${process.platform === "win32" ? "& " : ""}"${command}" status`);
}

async function uninstallService() {
  const paths = servicePaths();
  if (process.platform === "darwin") {
    spawnSync("launchctl", [
      "bootout",
      `gui/${process.getuid()}`,
      paths.definition,
    ]);
    await rm(paths.definition, { force: true });
  } else if (process.platform === "linux") {
    spawnSync("systemctl", [
      "--user",
      "disable",
      "--now",
      "token-usage.timer",
    ]);
    await rm(paths.definition, { force: true });
    await rm(paths.timer, { force: true });
    spawnSync("systemctl", ["--user", "daemon-reload"]);
  } else if (process.platform === "win32") {
    spawnSync("schtasks", ["/Delete", "/F", "/TN", paths.label]);
    await rm(paths.definition, { force: true });
    await rm(paths.launcher, { force: true });
  }
  console.log("后台任务已卸载，本地统计数据和设备配对信息仍保留");
}

function serviceStatus() {
  const paths = servicePaths();
  if (process.platform === "darwin") {
    return spawnSync("launchctl", ["print", `gui/${process.getuid()}/${paths.label}`])
      .status === 0;
  }
  if (process.platform === "linux") {
    return ["is-enabled", "is-active"].every((check) =>
      spawnSync("systemctl", ["--user", check, paths.label]).status === 0);
  }
  if (process.platform === "win32") {
    return (
      spawnSync("schtasks", ["/Query", "/TN", paths.label]).status === 0
    );
  }
  return false;
}

async function status() {
  const config = await readJson(CONFIG_PATH, null);
  const last = await readJson(STATUS_PATH, null);
  console.log(`采集器版本：${VERSION}`);
  console.log(`设备配对：${config?.deviceToken ? "已配对" : "未配对"}`);
  console.log(`后台任务：${serviceStatus() ? "已安装" : "未安装"}`);
  console.log(`最近同步：${last?.completedAt || "尚未同步"}`);
  if (config?.personalSources) printPersonalCoverage(last?.personal);
  printAntigravityScope(config);
  if (config?.antigravity === true) {
    if (last?.antigravity?.state) printAntigravityStatus(last.antigravity);
    console.log(`${ANTIGRAVITY_SOURCE} 最近完整扫描：${last?.antigravity?.scannedAt || "当前无可用结果"}`);
  }
  console.log(`数据目录：${DATA_DIR}`);
}

async function doctor() {
  const codexRoots = ["sessions", "archived_sessions"].map((name) => path.join(HOME_DIR, ".codex", name));
  const claudePath = path.join(HOME_DIR, ".claude", "projects");
  const hermesPath = path.join(HOME_DIR, ".hermes", "logs");
  console.log(`Node.js：${process.version}`);
  console.log(`系统：${platform()}-${arch()}`);
  console.log(`Codex 日志：${codexRoots.some(existsSync) ? "已发现" : "未发现"}`);
  console.log(`Codex .jsonl.zst：${typeof zlib.createZstdDecompress === "function" ? "支持" : "请升级 Node.js"}`);
  console.log(`Claude Code 日志：${existsSync(claudePath) ? "已发现" : "未发现"}`);
  console.log(`Hermes 日志：${existsSync(hermesPath) ? "已发现" : "未发现"}`);
  const config = await readJson(CONFIG_PATH, {});
  const inspection = await antigravityDoctor(HOME_DIR, config.antigravityT3Profile, { scope: config.antigravityScope });
  if (config.antigravityT3Profile) {
    console.log(`Antigravity 对话目录：T3 实例${inspection.roots.t3 ? "已发现" : "未发现"}`);
  } else {
    console.log(`Antigravity 对话目录：桌面端${inspection.roots.desktop ? "已发现" : "未发现"}，CLI ${inspection.roots.cli ? "已发现" : "未发现"}`);
  }
  console.log(`Antigravity SQLite: ${inspection.sqlite || "unavailable"}`);
  console.log(`Antigravity 额度命令：${inspection.agy ? "已发现 agy（需支持 usage --json 并已登录）" : "未发现 agy"}`);
  printAntigravityStatus(antigravityStatus(inspection.state, new Date(), inspection), { warn: true });
  await status();
}

function privacy() {
  console.log("词元用量采集器隐私边界");
  console.log("- 默认自动检查官网签名更新，仅下载更新清单与采集器，不发送配对或用量信息。可用 auto-update off 关闭。");
  console.log("- 上传：Token 数量、工具、模型、时间、随机设备标识和同步状态");
  console.log("- 仅在启用 personal 后读取本机各工具和所有本地 Antigravity 配置的历史用量，按日汇总到个人统计。");
  console.log("- 家庭 Antigravity 从获准统计的起点自动核验历史，补传缺失用量、哈希调用标识和可用额度窗口");
  console.log("- 本人同意自动匹配后，设备仅在本机比对家庭名单。仅匹配时发送本次核对摘要，组内可见确认的邮箱。");
  console.log("- 不上传：提示词、回复、代码、文件正文、项目名和本机文件路径");
  console.log("- 不上传：API Key、Cookie、密码、OAuth Token 和账号额度凭证");
  console.log(`- 本地配置：${DATA_DIR}`);
}

function help() {
  console.log(`词元用量采集器 ${VERSION}

用法：
  token-usage pair --code ABCD-EFGH [--personal] [--antigravity | --antigravity-only | --no-antigravity] [--antigravity-since <ISO时间>]
  token-usage pair --code ABCD-EFGH --antigravity-t3-profile <实例目录名|default> [--antigravity-since <ISO时间>]
  token-usage repair-antigravity [--antigravity-t3-profile <实例目录名|default>] [--antigravity-since <ISO时间>]
  token-usage antigravity-profiles
  token-usage run --once
  token-usage personal status|on|off
  token-usage preview --personal
  token-usage auto-update status|on|off
  token-usage preview [--antigravity | --antigravity-t3-profile <实例目录名|default>]
  token-usage status
  token-usage doctor
  token-usage privacy
  token-usage data
  token-usage service install|status|uninstall
`);
}

async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  if (command === "--version") {
    console.log(VERSION);
  } else if (command === "personal") {
    const [action = "status"] = args;
    if (!["on", "off", "status"].includes(action)) throw new Error("personal status|on|off");
    await withRunLock(async () => {
      const config = await readJson(CONFIG_PATH, {});
      if (!isPaired(config)) throw new Error("请先配对设备");
      if (action !== "status" && Boolean(config.personalSources) !== (action === "on")) {
        await replacePrivateJson(CONFIG_PATH + ".before-personal", config);
        config.personalSources = action === "on";
        await replacePrivateJson(CONFIG_PATH, config);
      }
      console.log("个人多工具采集" + (config.personalSources ? "已开启" : "已关闭") + "，家庭同步范围不变");
    }, { wait: true });
  } else if (command === "auto-update") {
    const [action = "status"] = args;
    if (!["on", "off", "status"].includes(action)) throw new Error("auto-update status|on|off");
    if (action !== "status") await withRunLock(() => setUpdateEnabled(DATA_DIR, action === "on"), { wait: true });
    console.log((await updateEnabled(DATA_DIR)) ? "自动升级已开启" : "自动升级已关闭");
  } else if (command === "pair" || command === "connect") {
    await withRunLock(() => pair(args), { wait: true });
  } else if (command === "repair-antigravity") {
    await enableAntigravity([...args, "--check"]);
    if (!args.includes("--check")) await finishInstall(await chooseRepairSource(args));
  } else if (command === "antigravity-profiles") {
    const profiles = await listAntigravityT3Profiles(HOME_DIR);
    if (profiles.length) console.log(profiles.join("\n"));
    else console.log("No local Antigravity T3 instances with readable usage files found.");
  } else if (command === "run" || command === "upload") {
    await withRunLock(async () => {
      try {
        await runPairedUsage(args);
      } finally {
        // An upload problem should not freeze the collector on a buggy release.
        if (command === "run" && args.length === 1 && args[0] === "--once" && existsSync(CONFIG_PATH)) {
          try {
            const result = await checkForUpdate(DATA_DIR, process.argv[1], VERSION);
            if (result === "installed") console.log("已验证并安装新版采集器，下次同步生效。");
          } catch {
            console.warn("自动升级未完成，保留原版，下次同步重试。");
          }
        }
      }
    }, { wait: args.includes("--verify-install") });
  } else if (command === "preview") {
    await preview(args);
  } else if (command === "status") {
    await status();
  } else if (command === "doctor") {
    await doctor();
  } else if (command === "privacy") {
    privacy();
  } else if (command === "data") {
    console.log(DATA_DIR);
  } else if (command === "service") {
    if (args[0] === "install") await installService();
    else if (args[0] === "uninstall") await uninstallService();
    else await status();
  } else if (command === "finish-install") {
    await finishInstall();
  } else if (command === "resolve-runtime") {
    await resolveInstallerRuntime(args);
  } else if (command === "probe-native-sqlite") {
    await probeNativeSqlite();
  } else {
    help();
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch(async (error) => {
    const message = error instanceof Error ? error.message : String(error);
    if (process.argv[2] === "run" || process.argv[2] === "upload") {
      await replacePrivateJson(STATUS_PATH, { ok: false, failedAt: new Date().toISOString(), message }).catch(() => {});
    }
    console.error(`错误：${message}`);
    process.exitCode = 1;
  });
}
