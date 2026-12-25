import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import zlib from "node:zlib";
const { zstdCompressSync } = zlib;
import { readNativeJson } from "../src/native-json.mjs";

const stamp = "2026-06-02T03:04:05.000Z";
const now = Date.parse("2026-06-03T00:00:00Z");
const confidential = "test prompt content that must never enter usage rows";

async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), "lexmet-native-json-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const file = async (pathname, bytes) => {
    const destination = join(home, ...pathname.split("/"));
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, bytes);
  };
  const jsonl = (pathname, ...entries) => {
    const content = entries.map(entry => JSON.stringify(entry)).join("\r\n") + "\r\n";
    return file(pathname, pathname.endsWith(".zst") ? zstdCompressSync(content) : content);
  };
  return { home, file, jsonl };
}

async function collect(homeDir) {
  const rows = [];
  const result = await readNativeJson({ homeDir, now, emit: row => rows.push(row) });
  return { ...result, rows };
}

function expected(source, model, inputTokens, outputTokens, cacheReadTokens = 0,
  cacheWriteTokens = 0, reasoningTokens = 0, startedAt = stamp) {
  return { source, model, startedAt, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}

function piMessage(id, model, usage, parentId) {
  return {
    id, parentId, type: "message", timestamp: stamp,
    message: { role: "assistant", model, usage, content: confidential },
  };
}

test("reads Gemini chat snapshots and compressed subagent logs without counting mirrors", async t => {
  const { home, file, jsonl } = await fixture(t);
  const primary = {
    id: "gemini-original", type: "gemini", timestamp: stamp, model: "gemini-3-pro-preview",
    content: confidential, tokens: { input: 105, output: 15, cached: 30, thoughts: 5, total: 120 },
  };
  const subagent = {
    id: "gemini-subagent", role: "assistant", createTime: stamp, modelVersion: "gemini-2.5-pro",
    usageMetadata: { promptTokenCount: 60, candidatesTokenCount: 9, thoughtsTokenCount: 4,
      toolUsePromptTokenCount: 2, totalTokenCount: 75 },
  };
  await file(".gemini/tmp/proj/chats/session.json", JSON.stringify({ sessionId: "original", messages: [primary] }));
  await jsonl(".gemini/tmp/proj/chats/session.jsonl", { sessionId: "original" }, primary,
    { ...primary, id: "user", type: "user" }, { ...primary, id: "future", timestamp: "2027-01-01T00:00:00Z" });
  await jsonl(".gemini-account-2-home/.gemini/tmp/proj/chats/parent/child.jsonl" + (zstdCompressSync ? ".zst" : ""), subagent);
  await file(".gemini/tmp/proj/logs.json", "unrelated text");
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 3);
  assert.deepEqual(failedSources, []);
  assert.deepEqual(rows.sort((a, b) => a.inputTokens - b.inputTokens), [
    expected("Gemini CLI", "gemini-2.5-pro", 62, 13, 0, 0, 4),
    expected("Gemini CLI", "gemini-3-pro-preview", 105, 15, 30, 0, 5),
  ]);
});

test("counts completed WorkBuddy calls once across the two native stores", async t => {
  const { home, jsonl } = await fixture(t);
  const record = {
    id: "work-assistant", type: "message", role: "assistant", status: "completed",
    completedAt: Date.parse(stamp) / 1000,
    message: { content: confidential },
    providerData: {
      requestModelId: "deepseek-v3.2",
      usage: { inputTokens: 140, outputTokens: 25,
        inputTokensDetails: [{ cachedTokens: 40 }], output_details: { reasoning_tokens: 5 } },
      rawUsage: { prompt_cache_hit_tokens: 40, prompt_cache_miss_tokens: 100 },
    },
  };
  const small = { ...record, providerData: {
    requestModelId: "deepseek-v3.2", usage: { inputTokens: 100, outputTokens: 1 },
  } };
  await jsonl(".workbuddy-ai/projects/p/s.jsonl", record,
    { ...record, id: "in-flight", status: "streaming" },
    { type: "function_call", id: "provider-call", timestamp: stamp,
      providerData: { requestModelId: "hunyuan", rawUsage: { prompt_tokens: 50, completion_tokens: 5 } } });
  await jsonl(".workbuddy/projects/other/copied.jsonl", small);
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 2);
  assert.deepEqual(failedSources, []);
  assert.deepEqual(rows.sort((a, b) => a.inputTokens - b.inputTokens), [
    expected("WorkBuddy", "hunyuan", 50, 5),
    expected("WorkBuddy", "deepseek-v3.2", 140, 25, 40, 0, 5),
  ]);
});

test("CodeBuddy includes cache creation and reads without merging separate calls in one turn", async t => {
  const { home, jsonl } = await fixture(t);
  const record = {
    type: "message", conversationRequestId: "same-turn", timestamp: Date.parse(stamp),
    providerData: { messageId: "provider-call-one" },
    message: { id: "", role: "assistant", model: "claude-sonnet-4-6", content: confidential, usage: {
      input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 20, cache_creation_input_tokens: 6,
    } },
  };
  await jsonl(".codebuddy/projects/p/s.jsonl", record,
    { ...record, providerData: { messageId: "provider-call-two" } },
    { ...record, message: { ...record.message, role: "user" } });
  await jsonl(".codebuddy/projects/p/subagents/copied.jsonl", record);
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 2);
  assert.deepEqual(failedSources, []);
  assert.deepEqual(rows, Array(2).fill(expected("CodeBuddy", "claude-sonnet-4-6", 126, 10, 20, 6)));
});

test("Pi, Cola and OpenClaw deduplicate copied rows within a source and keep reasoning in output", async t => {
  const { home, jsonl } = await fixture(t);
  const baseUsage = { input: 11, output: 9, cacheRead: 5, cacheWrite: 3, reasoning: 4, totalTokens: 28 };
  const event = piMessage("a1b2c3d4", "gpt-5.5", baseUsage, "parent");
  const shared = ["pi", "Cola", "OpenClaw"];
  const locations = [".pi/agent/sessions/p", ".cola/sessions/p", ".openclaw/agents/p/sessions"];
  for (const folder of locations) {
    await jsonl(folder + "/original.jsonl", { type: "session", id: "original" }, event);
    await jsonl(folder + "/fork.jsonl", { type: "session", id: "fork" }, event,
      { ...event, id: "next", parentId: event.id, timestamp: "2026-06-02T03:04:06.000Z" });
  }
  await jsonl(".openclaw-backup/agents/p/sessions/copied.jsonl", event,
    piMessage("new", "gpt-5.5", { prompt_tokens: 21, completion_tokens: 9,
      prompt_tokens_details: { cached_tokens: 5 }, completion_tokens_details: { reasoning_tokens: 2 } }));
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 7);
  assert.deepEqual(failedSources, []);
  const standardRows = shared.flatMap(source => [
    expected(source, "gpt-5.5", 19, 9, 5, 3, 4),
    expected(source, "gpt-5.5", 19, 9, 5, 3, 4, "2026-06-02T03:04:06.000Z"),
  ]);
  for (const row of [...standardRows, expected("OpenClaw", "gpt-5.5", 21, 9, 5, 0, 2)]) {
    assert.ok(rows.some(value => JSON.stringify(value) === JSON.stringify(row)));
  }
  assert.equal(rows.length, 7);
  assert.ok(!JSON.stringify(rows).includes(confidential));
});

test("treats empty installs as normal and reports incomplete sources", async t => {
  const { home, file, jsonl } = await fixture(t);
  assert.deepEqual(await collect(home), { files: 0, failedSources: [], rows: [] });
  await file(".gemini/tmp/p/chats/session.json", "{broken");
  await file(".workbuddy/projects/p/session.jsonl.zst", "not compressed");
  await file(".codebuddy/projects/p/session.jsonl", "{}\n{broken\n");
  await file(".openclaw/agents", "not a directory");
  await jsonl(".pi/agent/sessions/p/session.jsonl", piMessage("good", "gpt-5.5", { input: 2, output: 1 }));
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 4);
  assert.deepEqual(failedSources, ["Gemini CLI", "WorkBuddy", "CodeBuddy", "OpenClaw"]);
  assert.deepEqual(rows, [expected("pi", "gpt-5.5", 2, 1)]);
});

test("follows relocated session directories, handles cycles and avoids hard paths on Windows", async t => {
  const { home, jsonl } = await fixture(t);
  await jsonl("relocated/p/session.jsonl", piMessage("id", "gpt-5.5", { input: 2, output: 1 }));
  const dest = join(home, ".cola", "sessions");
  const target = join(home, "relocated");
  await mkdir(dirname(dest), { recursive: true });
  await symlink(target, dest, "junction");
  await symlink(target, join(target, "cycle"), "junction");
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 1);
  assert.deepEqual(failedSources, []);
  assert.deepEqual(rows, [expected("Cola", "gpt-5.5", 2, 1)]);
});

test("collapses anonymous transcript mirrors with matching occurrence counts", async t => {
  const { home, jsonl } = await fixture(t);
  const header = { type: "session", id: "session-id" };
  const event = piMessage(null, "gpt-5.5", { input: 7, output: 2 });
  await jsonl(".pi/agent/sessions/p/original.jsonl", header, event, event);
  await jsonl(".pi/agent/sessions/p/mirror.jsonl" + (zstdCompressSync ? ".zst" : ""), header, event, event);
  const { rows, files, failedSources } = await collect(home);
  assert.equal(files, 2);
  assert.deepEqual(failedSources, []);
  assert.deepEqual(rows, Array(2).fill(expected("pi", "gpt-5.5", 7, 2)));
});
