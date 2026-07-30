#!/usr/bin/env node

import {
  chmod,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { homedir, hostname, platform, arch } from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { JSONParser, TokenType } from "@streamparser/json";
import pricingCatalog from "./generated-pricing-catalog.mjs";

const VERSION = "0.3.8";
export const PRICING_VERSION = pricingCatalog.catalogVersion;
const STATE_VERSION = 6;
const PAIR_URL =
  "https://api.lexmet.com/api/token/v1/devices/pair";
const HEARTBEAT_URL =
  "https://api.lexmet.com/api/token/v1/devices/heartbeat";
const UPLOAD_URL =
  "https://api.lexmet.com/api/token/v1/usage-events/batch";
const RECONCILE_URL =
  "https://api.lexmet.com/api/token/v1/usage-events/reconcile";
const ALLOWED_NETWORK_URLS = new Set([
  PAIR_URL,
  HEARTBEAT_URL,
  UPLOAD_URL,
  RECONCILE_URL,
]);
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;
const UPLOAD_REQUEST_TIMEOUT_MS = 120_000;
const UPLOAD_BATCH_SIZE = 10;
const MAX_JSONL_RECORD_BYTES = 8 * 1024 * 1024;
const MAX_JSON_DEPTH = 64;
const MAX_JSON_STRING_LENGTH = 1024 * 1024;
const MAX_PROJECTED_STRING_LENGTH = 512;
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
const HOME_DIR = process.env.TOKEN_USAGE_HOME || homedir();
const DATA_DIR =
  process.env.TOKEN_USAGE_DATA_DIR ||
  (process.platform === "win32"
    ? path.join(
        process.env.LOCALAPPDATA || path.join(HOME_DIR, "AppData", "Local"),
        "TokenUsage",
      )
    : path.join(HOME_DIR, ".token-usage"));
const CONFIG_PATH = path.join(DATA_DIR, "config.json");
const STATE_PATH = path.join(DATA_DIR, "state.json");
const STATUS_PATH = path.join(DATA_DIR, "status.json");
const LOG_PATH = path.join(DATA_DIR, "collector.log");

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

export async function readProjectedJsonLines(filePath, paths, visitor) {
  const input = createReadStream(filePath);
  let parser = null;
  let projection = null;
  let recordBytes = 0;
  let recordInvalid = false;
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
        if (!parser.isEnded) {
          parser.end();
        }
        await visitor(projection);
      } catch {
        // A partially written final line is expected while an AI tool is running.
      }
    }
    parser = null;
    projection = null;
    recordBytes = 0;
    recordInvalid = false;
    depth = 0;
  }

  function feed(segment) {
    recordBytes += segment.length;
    if (recordBytes > MAX_JSONL_RECORD_BYTES) {
      recordInvalid = true;
      parser = null;
      projection = null;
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
      projection = null;
    }
  }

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
  let sessionId = path.basename(filePath, ".jsonl");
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
    totalTokens:
      numberValue(usage.total_tokens) || inputTokens + outputTokens,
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

function dateInShanghai(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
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
    totalTokens:
      numberValue(usage && usage.total_tokens) ||
      inputTokens + outputTokens,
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
        totalTokens: bucket.totalTokens,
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
  let sessionId = path.basename(filePath, ".jsonl");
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
} = {}) {
  const buckets = new Map();
  const codexCandidates = new Map();
  for (const filePath of codexFiles) {
    const rollout = await readCodexUsagePoints(filePath);
    const candidates = codexCandidates.get(rollout.sessionId) || [];
    candidates.push(rollout);
    codexCandidates.set(rollout.sessionId, candidates);
  }

  const codexSessions = new Map();
  for (const [sessionId, candidates] of codexCandidates) {
    const winner = candidates.sort(
      (left, right) =>
        right.parsedRecordCount - left.parsedRecordCount ||
        right.rawTokenCount - left.rawTokenCount ||
        right.points.length - left.points.length,
    )[0];
    codexSessions.set(sessionId, winner);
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
  return finalizeDailyEvents(buckets);
}

async function listFiles(root, suffix) {
  if (!existsSync(root)) return [];
  const result = [];
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    let entries = [];
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(suffix)) {
        result.push(fullPath);
      }
    }
  }
  return result;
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

async function scanUsage({ ignoreState = false } = {}) {
  const previousState = ignoreState
    ? { files: {} }
    : await readJson(STATE_PATH, { files: {} });
  const mustRebuild =
    ignoreState ||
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
  const sources = [
    {
      id: "codex",
      kind: "codex",
      root: path.join(HOME_DIR, ".codex", "sessions"),
      suffix: ".jsonl",
    },
    {
      id: "codex-archived",
      kind: "codex",
      root: path.join(HOME_DIR, ".codex", "archived_sessions"),
      suffix: ".jsonl",
    },
    {
      id: "claude",
      kind: "claude",
      root: path.join(HOME_DIR, ".claude", "projects"),
      suffix: ".jsonl",
    },
  ];

  let filesChanged = mustRebuild;
  for (const source of sources) {
    source.files = await listFiles(source.root, source.suffix);
    logFiles += source.files.length;
    for (const filePath of source.files) {
      const signature = await fileSignature(filePath);
      const stateKey = stateFileKey(source.id, source.root, filePath);
      nextFiles[stateKey] = signature;
      if (previousState.files?.[stateKey] !== signature) {
        filesChanged = true;
      }
    }
  }
  if (
    Object.keys(previousState.files || {}).some(
      (stateKey) => !Object.hasOwn(nextFiles, stateKey),
    )
  ) {
    filesChanged = true;
  }

  if (!filesChanged) {
    return {
      events: [],
      needsReconcile: false,
      nextFiles,
      sessions: Object.fromEntries(sessions),
      logFiles,
      parsedFiles,
    };
  }

  const dailyEvents = await buildDailyUsageEvents({
    codexFiles: sources
      .filter((source) => source.kind === "codex")
      .flatMap((source) => source.files),
    claudeFiles: sources
      .filter((source) => source.kind === "claude")
      .flatMap((source) => source.files),
  });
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
    changedEvents: changedSessionKeys.size,
    needsReconcile: true,
    nextFiles,
    sessions: Object.fromEntries(nextSessions),
    logFiles,
    parsedFiles,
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

async function pair(args) {
  const code = optionValue(args, "--code", args[0] || "");
  if (!code) throw new Error("缺少配对码，请使用 --code ABCD-EFGH");
  const existing = await readJson(CONFIG_PATH, {});
  const deviceId =
    typeof existing.deviceId === "string" ? existing.deviceId : randomUUID();
  const data = await fetchJson(PAIR_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pairCode: code,
      deviceId,
      deviceName: hostname(),
      platform: `${platform()}-${arch()}`,
      collectorVersion: VERSION,
    }),
  });
  await writePrivateJson(CONFIG_PATH, {
    deviceId,
    deviceToken: data.deviceToken,
    pairedAt: new Date().toISOString(),
  });
  console.log(`配对成功：${hostname()} (${platform()}-${arch()})`);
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

async function sendHeartbeat(config) {
  return fetchJson(
    HEARTBEAT_URL,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.deviceToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ collectorVersion: VERSION }),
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
      sha256: manifestHash,
      collectorVersion: VERSION,
      pricingVersion: PRICING_VERSION,
    },
    events,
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
  console.log(
    `权威校正完成：保留 ${numberValue(data.accepted)} 条，清理 ${numberValue(data.deleted)} 条旧记录，重建 ${numberValue(data.affectedDates)} 天`,
  );
  return data;
}

async function runOnce() {
  const config = await readJson(CONFIG_PATH, null);
  if (!config?.deviceToken) {
    throw new Error("设备尚未配对，请先登录词元用量官网生成配对码");
  }
  const startedAt = new Date().toISOString();
  let heartbeatAt = null;
  let heartbeatError = null;
  try {
    const heartbeat = await sendHeartbeat(config);
    heartbeatAt = heartbeat.lastSeenAt || new Date().toISOString();
  } catch (error) {
    heartbeatError = String(error && error.message ? error.message : error).slice(
      0,
      240,
    );
    console.warn(`设备心跳暂时失败，继续检查用量：${heartbeatError}`);
  }
  const scan = await scanUsage();
  let accepted = 0;
  let deleted = 0;
  if (scan.needsReconcile) {
    const result = await reconcileEvents(config, scan.events);
    accepted = numberValue(result.accepted);
    deleted = numberValue(result.deleted);
  }
  await writePrivateJson(STATE_PATH, {
    files: scan.nextFiles,
    sessions: scan.sessions,
    stateVersion: STATE_VERSION,
    pricingVersion: PRICING_VERSION,
    updatedAt: new Date().toISOString(),
  });
  await writePrivateJson(STATUS_PATH, {
    ok: true,
    startedAt,
    completedAt: new Date().toISOString(),
    heartbeatAt,
    heartbeatOk: Boolean(heartbeatAt),
    heartbeatError,
    scannedChanges: scan.events.length,
    accepted,
    deleted,
  });
  console.log(
    !scan.needsReconcile
      ? "同步完成：没有发现新增或变化的会话"
      : `同步完成：已校正 ${accepted} 条日记录`,
  );
}

async function preview() {
  const scan = await scanUsage({ ignoreState: true });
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
  console.log("本次仅本地预览，没有上传数据。");
}

function xmlEscape(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function systemdQuote(value) {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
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
    label: "TokenUsageCollector",
  };
}

async function installService() {
  const collectorPath = path.resolve(process.argv[1]);
  const nodePath = process.execPath;
  const paths = servicePaths();
  await mkdir(path.dirname(paths.definition), { recursive: true });

  if (process.platform === "darwin") {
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
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>1800</integer>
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
    const service = `[Unit]
Description=Token Usage Collector

[Service]
Type=oneshot
ExecStart=${systemdQuote(nodePath)} ${systemdQuote(collectorPath)} run --once
`;
    const timer = `[Unit]
Description=Run Token Usage Collector every 30 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=30min
Persistent=true

[Install]
WantedBy=timers.target
`;
    await writeFile(paths.definition, service, "utf8");
    await writeFile(paths.timer, timer, "utf8");
    execFileSync("systemctl", ["--user", "daemon-reload"]);
    execFileSync("systemctl", [
      "--user",
      "enable",
      "--now",
      "token-usage.timer",
    ]);
  } else if (process.platform === "win32") {
    const wrapper = `@echo off\r\n"${nodePath}" "${collectorPath}" run --once >> "${LOG_PATH}" 2>&1\r\n`;
    await writeFile(paths.definition, wrapper, "utf8");
    const taskCommand = `cmd.exe /d /c ""${paths.definition}""`;
    execFileSync("schtasks", [
      "/Create",
      "/F",
      "/SC",
      "MINUTE",
      "/MO",
      "30",
      "/TN",
      paths.label,
      "/TR",
      taskCommand,
    ]);
  } else {
    throw new Error(`暂不支持 ${process.platform}`);
  }
  console.log("后台任务已安装：每 30 分钟自动同步一次");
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
    return (
      spawnSync("systemctl", [
        "--user",
        "is-enabled",
        "token-usage.timer",
      ]).status === 0
    );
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
  console.log(`数据目录：${DATA_DIR}`);
}

async function doctor() {
  const codexPath = path.join(HOME_DIR, ".codex", "sessions");
  const claudePath = path.join(HOME_DIR, ".claude", "projects");
  console.log(`Node.js：${process.version}`);
  console.log(`系统：${platform()}-${arch()}`);
  console.log(`Codex 日志：${existsSync(codexPath) ? "已发现" : "未发现"}`);
  console.log(`Claude Code 日志：${existsSync(claudePath) ? "已发现" : "未发现"}`);
  await status();
}

function privacy() {
  console.log("词元用量采集器隐私边界");
  console.log("- 上传：Token 数量、工具、模型、时间、随机设备标识和同步状态");
  console.log("- 不上传：提示词、回复、代码、文件正文、项目名和本机文件路径");
  console.log("- 不上传：API Key、Cookie、密码、OAuth Token 和账号额度凭证");
  console.log(`- 本地配置：${DATA_DIR}`);
}

function help() {
  console.log(`词元用量采集器 ${VERSION}

用法：
  token-usage pair --code ABCD-EFGH
  token-usage run --once
  token-usage preview
  token-usage status
  token-usage doctor
  token-usage privacy
  token-usage data
  token-usage service install|status|uninstall
`);
}

async function main() {
  const [command = "help", ...args] = process.argv.slice(2);
  if (command === "pair" || command === "connect") {
    await pair(args);
  } else if (command === "run" || command === "upload") {
    await runOnce();
  } else if (command === "preview") {
    await preview();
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
  } else {
    help();
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch(async (error) => {
    const message = error instanceof Error ? error.message : String(error);
    await mkdir(DATA_DIR, { recursive: true }).catch(() => {});
    await writeFile(
      STATUS_PATH,
      `${JSON.stringify(
        {
          ok: false,
          failedAt: new Date().toISOString(),
          message,
        },
        null,
        2,
      )}\n`,
      "utf8",
    ).catch(() => {});
    console.error(`错误：${message}`);
    process.exitCode = 1;
  });
}
