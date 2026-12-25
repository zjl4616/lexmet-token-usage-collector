import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildDailyUsageEvents,
  estimateApiCost,
  mergeUsageSnapshots,
  parseClaudeFile,
  parseCodexFile,
  PRICING_VERSION,
  buildHermesUsageEvents,
  parseHermesLogLine,
  readProjectedJsonLines,
} from "../src/token-usage-collector.mjs";

test("collector merges resumed files into one monotonic session snapshot", () => {
  const earlier = {
    eventId: "session-1",
    source: "Codex",
    startedAt: "2026-07-27T00:00:00.000Z",
    endedAt: "2026-07-27T01:00:00.000Z",
    inputTokens: 900,
    outputTokens: 100,
    totalTokens: 1000,
    collectorVersion: "0.3.1",
  };
  const resumed = {
    ...earlier,
    startedAt: "2026-07-28T00:00:00.000Z",
    endedAt: "2026-07-28T02:00:00.000Z",
    inputTokens: 1800,
    outputTokens: 200,
    totalTokens: 2000,
  };
  const staleSplit = {
    ...earlier,
    startedAt: "2026-07-29T00:00:00.000Z",
    endedAt: "2026-07-29T01:00:00.000Z",
    totalTokens: 800,
  };

  const merged = mergeUsageSnapshots(
    mergeUsageSnapshots(earlier, resumed),
    staleSplit,
  );
  assert.equal(merged.totalTokens, 2000);
  assert.equal(merged.startedAt, earlier.startedAt);
  assert.equal(merged.endedAt, staleSplit.endedAt);
  assert.equal(merged.collectorVersion, "0.5.1");
});

test("OpenAI pricing separates cached input and applies long-context rates", () => {
  const short = estimateApiCost({
    provider: "OpenAI",
    model: "gpt-5.6-sol",
    inputTokens: 100_000,
    outputTokens: 10_000,
    cacheReadTokens: 90_000,
    cacheWriteTokens: 0,
  });
  const long = estimateApiCost({
    provider: "OpenAI",
    model: "gpt-5.6-sol",
    inputTokens: 300_000,
    outputTokens: 10_000,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
  });

  assert.equal(short.estimatedCostMicros, 395_000);
  assert.equal(short.longContext, false);
  assert.equal(long.estimatedCostMicros, 3_450_000);
  assert.equal(long.pricingVersion, PRICING_VERSION);
});

test("pricing leaves unknown models explicitly uncalculated", () => {
  assert.equal(
    estimateApiCost({
      provider: "Unknown",
      model: "private-model",
      inputTokens: 1000,
      outputTokens: 100,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    }),
    null,
  );
});

test("Hermes log parser keeps structured usage without retaining prompt text", () => {
  const record = parseHermesLogLine(
    "2026-07-28 08:01:02,123 INFO [session-hermes] agent.conversation_loop: API call #7: model=gpt-5.6-sol provider=custom in=100000 out=800 total=100800 latency=2.1s cache=90000/100000 (90%) prompt=must-not-be-read",
  );
  assert.equal(record.sessionId, "session-hermes");
  assert.equal(record.model, "gpt-5.6-sol");
  assert.equal(record.inputTokens, 100_000);
  assert.equal(record.cacheReadTokens, 90_000);
  assert.equal(record.outputTokens, 800);
  assert.equal(record.totalTokens, 100_800);
  assert.equal(JSON.stringify(record).includes("must-not-be-read"), false);
});

test("Hermes log usage is split by Shanghai date and priced like other structured sources", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-hermes-"));
  const filePath = path.join(directory, "agent.log");
  await writeFile(
    filePath,
    [
      "2026-07-27 23:59:00,000 INFO [session-hermes] agent.conversation_loop: API call #1: model=gpt-5.6-sol provider=custom in=1000 out=100 total=1100 latency=1.0s cache=500/1000 (50%)",
      "2026-07-28 00:01:00,000 INFO [session-hermes] agent.conversation_loop: API call #2: model=gpt-5.6-sol provider=custom in=2000 out=200 total=2200 latency=1.0s cache=1000/2000 (50%)",
    ].join("\n"),
  );
  const events = await buildHermesUsageEvents({ hermesLogFiles: [filePath] });
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((event) => event.totalTokens),
    [1100, 2200],
  );
  assert.equal(events.every((event) => event.source === "Hermes"), true);
  assert.equal(events.every((event) => event.pricingVersion === PRICING_VERSION), true);
});

test("Codex parser reads only structured token counters", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-codex-"));
  const filePath = path.join(directory, "session.jsonl");
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T00:00:00.000Z",
        type: "session_meta",
        payload: { id: "session-1", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T00:01:00.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T00:02:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 1000,
              cached_input_tokens: 700,
              cache_write_input_tokens: 0,
              output_tokens: 80,
              reasoning_output_tokens: 20,
              total_tokens: 1080,
            },
          },
        },
      }),
    ].join("\n"),
  );

  const event = await parseCodexFile(filePath);
  assert.equal(event.eventId, "session-1");
  assert.equal(event.totalTokens, 1080);
  assert.equal(event.cacheReadTokens, 700);
  assert.equal(event.provider, "OpenAI");
  assert.equal(event.estimatedCostMicros, 4250);
  assert.equal(event.pricingVersion, PRICING_VERSION);
});

test("Claude parser deduplicates repeated assistant message snapshots", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-claude-"));
  const filePath = path.join(directory, "session.jsonl");
  const message = {
    id: "msg-1",
    model: "claude-sonnet-4",
    usage: {
      input_tokens: 100,
      output_tokens: 20,
      cache_read_input_tokens: 500,
      cache_creation_input_tokens: 30,
    },
  };
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T00:00:00.000Z",
        type: "assistant",
        sessionId: "session-2",
        uuid: "row-1",
        message,
      }),
      JSON.stringify({
        timestamp: "2026-07-28T00:01:00.000Z",
        type: "assistant",
        sessionId: "session-2",
        uuid: "row-2",
        message,
      }),
    ].join("\n"),
  );

  const event = await parseClaudeFile(filePath);
  assert.equal(event.eventId, "session-2");
  assert.equal(event.totalTokens, 650);
  assert.equal(event.inputTokens, 630);
  assert.equal(event.outputTokens, 20);
  assert.equal(event.cacheReadTokens, 500);
  assert.equal(event.provider, "Anthropic");
  assert.equal(event.estimatedCostMicros, 863);
  assert.equal(event.pricingVersion, PRICING_VERSION);
});

test("stream parser retains only explicitly projected fields", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-projection-"));
  const filePath = path.join(directory, "session.jsonl");
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T00:00:00.000Z",
        prompt: "secret prompt that must not be retained",
        payload: {
          info: {
            total_token_usage: {
              input_tokens: 42,
            },
          },
          reply: "secret reply that must not be retained",
        },
      }),
    ].join("\n"),
  );

  const records = [];
  await readProjectedJsonLines(
    filePath,
    ["$.timestamp", "$.payload.info.total_token_usage.*"],
    (record) => {
      records.push({ ...record });
    },
  );

  assert.deepEqual(records, [
    {
      timestamp: "2026-07-28T00:00:00.000Z",
      "payload.info.total_token_usage.input_tokens": 42,
    },
  ]);
  assert.equal(JSON.stringify(records).includes("secret"), false);
});

test("daily builder splits cumulative Codex usage at Shanghai midnight", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-codex-"));
  const filePath = path.join(directory, "session.jsonl");
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-27T15:59:00.000Z",
        type: "session_meta",
        payload: { id: "session-cross-day", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-27T15:59:10.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6-sol" },
      }),
      JSON.stringify({
        timestamp: "2026-07-27T15:59:20.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 900,
              cached_input_tokens: 600,
              output_tokens: 100,
              total_tokens: 1000,
            },
          },
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-27T16:01:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 1350,
              cached_input_tokens: 900,
              output_tokens: 150,
              total_tokens: 1500,
            },
          },
        },
      }),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({ codexFiles: [filePath] });
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((event) => event.totalTokens),
    [1000, 500],
  );
  assert.deepEqual(
    events.map((event) => event.startedAt),
    ["2026-07-27T15:59:20.000Z", "2026-07-27T16:01:00.000Z"],
  );
  assert.equal(
    events.reduce((sum, event) => sum + event.totalTokens, 0),
    1500,
  );
});

test("daily builder deduplicates repeated Codex log rolls", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-roll-"));
  const rows = [
    JSON.stringify({
      timestamp: "2026-07-28T01:00:00.000Z",
      type: "session_meta",
      payload: { id: "session-rolled", model_provider: "openai" },
    }),
    JSON.stringify({
      timestamp: "2026-07-28T01:00:01.000Z",
      type: "turn_context",
      payload: { model: "gpt-5.6-sol" },
    }),
    JSON.stringify({
      timestamp: "2026-07-28T01:01:00.000Z",
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: {
            input_tokens: 900,
            cached_input_tokens: 500,
            output_tokens: 100,
            total_tokens: 1000,
          },
        },
      },
    }),
  ];
  const firstPath = path.join(directory, "first.jsonl");
  const secondPath = path.join(directory, "second.jsonl");
  await writeFile(firstPath, rows.join("\n"));
  await writeFile(
    secondPath,
    [
      ...rows,
      JSON.stringify({
        timestamp: "2026-07-28T02:00:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 1350,
              cached_input_tokens: 750,
              output_tokens: 150,
              total_tokens: 1500,
            },
          },
        },
      }),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({
    codexFiles: [firstPath, secondPath],
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].totalTokens, 1500);
});

test("daily builder skips repeated last_token_usage when cumulative counters do not advance", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-last-"));
  const filePath = path.join(directory, "session.jsonl");
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-17T13:00:00.000Z",
        type: "session_meta",
        payload: { id: "session-paused-counter", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-17T13:00:01.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6-sol" },
      }),
      JSON.stringify({
        timestamp: "2026-07-17T13:01:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 900,
              output_tokens: 100,
              total_tokens: 1000,
            },
            last_token_usage: {
              input_tokens: 900,
              output_tokens: 100,
              total_tokens: 1000,
            },
          },
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-17T13:02:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 900,
              output_tokens: 100,
              total_tokens: 1000,
            },
            last_token_usage: {
              input_tokens: 180,
              output_tokens: 20,
              total_tokens: 200,
            },
          },
        },
      }),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({ codexFiles: [filePath] });
  assert.equal(events.length, 1);
  assert.equal(events[0].totalTokens, 1000);
  assert.equal(events[0].inputTokens, 900);
  assert.equal(events[0].outputTokens, 100);
});

test("daily builder selects the most complete physical Codex rollout", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-physical-"));
  const firstPath = path.join(directory, "first.jsonl");
  const secondPath = path.join(directory, "second.jsonl");
  const meta = (timestamp) =>
    JSON.stringify({
      timestamp,
      type: "session_meta",
      payload: {
        id: "session-physical-copy",
        timestamp: "2026-07-28T01:00:00.000Z",
        model_provider: "openai",
      },
    });
  const context = (timestamp) =>
    JSON.stringify({
      timestamp,
      type: "turn_context",
      payload: { model: "gpt-5.6-sol" },
    });
  const usage = (timestamp, totalTokens, lastTokens) =>
    JSON.stringify({
      timestamp,
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: {
            input_tokens: totalTokens - 100,
            output_tokens: 100,
            total_tokens: totalTokens,
          },
          last_token_usage: {
            input_tokens: lastTokens - 10,
            output_tokens: 10,
            total_tokens: lastTokens,
          },
        },
      },
    });

  await writeFile(
    firstPath,
    [
      meta("2026-07-28T01:00:00.000Z"),
      context("2026-07-28T01:00:01.000Z"),
      usage("2026-07-28T01:01:00.000Z", 1000, 1000),
      usage("2026-07-28T01:02:00.000Z", 2000, 1000),
    ].join("\n"),
  );
  await writeFile(
    secondPath,
    [
      meta("2026-07-28T01:10:00.000Z"),
      context("2026-07-28T01:10:01.000Z"),
      usage("2026-07-28T01:11:00.000Z", 1000, 1000),
      usage("2026-07-28T01:12:00.000Z", 2000, 1000),
      usage("2026-07-28T01:13:00.000Z", 3000, 1000),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({
    codexFiles: [firstPath, secondPath],
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].totalTokens, 3000);
});

test("daily builder excludes parent history copied into a Codex subagent", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-subagent-"));
  const parentPath = path.join(directory, "parent.jsonl");
  const childPath = path.join(directory, "child.jsonl");
  const tokenPayload = (totalTokens, lastTokens) => ({
    type: "token_count",
    info: {
      model: "gpt-5.6-sol",
      total_token_usage: {
        input_tokens: totalTokens - 100,
        output_tokens: 100,
        total_tokens: totalTokens,
      },
      last_token_usage: {
        input_tokens: lastTokens - 10,
        output_tokens: 10,
        total_tokens: lastTokens,
      },
    },
  });

  await writeFile(
    parentPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T01:00:00.000Z",
        type: "session_meta",
        payload: {
          id: "session-parent",
          timestamp: "2026-07-28T01:00:00.000Z",
          model_provider: "openai",
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:01:00.000Z",
        type: "event_msg",
        payload: tokenPayload(1000, 1000),
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:02:00.000Z",
        type: "event_msg",
        payload: tokenPayload(2000, 1000),
      }),
    ].join("\n"),
  );
  await writeFile(
    childPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T01:10:00.000Z",
        type: "session_meta",
        payload: {
          id: "session-child",
          timestamp: "2026-07-28T01:10:00.000Z",
          model_provider: "openai",
          source: {
            subagent: {
              thread_spawn: { parent_thread_id: "session-parent" },
            },
          },
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:10:00.100Z",
        type: "session_meta",
        payload: {
          id: "session-parent",
          timestamp: "2026-07-28T01:00:00.000Z",
          model_provider: "openai",
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:10:01.000Z",
        type: "event_msg",
        payload: tokenPayload(1000, 1000),
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:10:02.000Z",
        type: "event_msg",
        payload: tokenPayload(2000, 1000),
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:10:03.000Z",
        type: "event_msg",
        payload: {
          type: "task_started",
          started_at: Date.parse("2026-07-28T01:10:00.000Z") / 1000,
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:10:04.000Z",
        type: "event_msg",
        payload: tokenPayload(2500, 500),
      }),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({
    codexFiles: [parentPath, childPath],
  });
  assert.equal(events.length, 2);
  assert.equal(
    events.reduce((sum, event) => sum + event.totalTokens, 0),
    2500,
  );
});

test("daily builder excludes parent suffix copied into a Codex fork", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-fork-"));
  const parentPath = path.join(directory, "parent.jsonl");
  const forkPath = path.join(directory, "fork.jsonl");
  const tokenRow = (timestamp, totalTokens, lastTokens) =>
    JSON.stringify({
      timestamp,
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          model: "gpt-5.6-sol",
          total_token_usage: {
            input_tokens: totalTokens - 100,
            output_tokens: 100,
            total_tokens: totalTokens,
          },
          last_token_usage: {
            input_tokens: lastTokens - 10,
            output_tokens: 10,
            total_tokens: lastTokens,
          },
        },
      },
    });

  await writeFile(
    parentPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T01:00:00.000Z",
        type: "session_meta",
        payload: {
          id: "session-fork-parent",
          timestamp: "2026-07-28T01:00:00.000Z",
          model_provider: "openai",
        },
      }),
      tokenRow("2026-07-28T01:01:00.000Z", 1000, 1000),
      tokenRow("2026-07-28T01:02:00.000Z", 2000, 1000),
      tokenRow("2026-07-28T01:03:00.000Z", 3000, 1000),
    ].join("\n"),
  );
  await writeFile(
    forkPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T01:04:00.000Z",
        type: "session_meta",
        payload: {
          id: "session-fork-child",
          timestamp: "2026-07-28T01:04:00.000Z",
          forked_from_id: "session-fork-parent",
          model_provider: "openai",
        },
      }),
      tokenRow("2026-07-28T01:04:01.000Z", 2000, 1000),
      tokenRow("2026-07-28T01:04:02.000Z", 3000, 1000),
      tokenRow("2026-07-28T01:04:03.000Z", 3500, 500),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({
    codexFiles: [parentPath, forkPath],
  });
  assert.equal(events.length, 2);
  assert.equal(
    events.reduce((sum, event) => sum + event.totalTokens, 0),
    3500,
  );
});

test("daily builder keeps standard and long-context requests in separate pricing tiers", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-tier-"));
  const filePath = path.join(directory, "session.jsonl");
  const usageRow = (timestamp, inputTokens, outputTokens) =>
    JSON.stringify({
      timestamp,
      type: "event_msg",
      payload: {
        type: "token_count",
        info: {
          total_token_usage: {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
          },
          last_token_usage: {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            total_tokens: inputTokens + outputTokens,
          },
        },
      },
    });
  await writeFile(
    filePath,
    [
      JSON.stringify({
        timestamp: "2026-07-17T13:00:00.000Z",
        type: "session_meta",
        payload: { id: "session-pricing-tier", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-17T13:00:01.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6-terra" },
      }),
      usageRow("2026-07-17T13:01:00.000Z", 100_000, 10_000),
      usageRow("2026-07-17T13:02:00.000Z", 300_000, 10_000),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({ codexFiles: [filePath] });
  assert.equal(events.length, 2);
  assert.deepEqual(
    events.map((event) => event.pricingTier).sort(),
    ["long_context", "standard"],
  );
  assert.equal(
    events.reduce((sum, event) => sum + event.estimatedCostMicros, 0),
    400_000 + 1_725_000,
  );
});

test("daily builder deduplicates Claude messages across files", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-daily-claude-"));
  const firstPath = path.join(directory, "first.jsonl");
  const secondPath = path.join(directory, "second.jsonl");
  const repeated = {
    timestamp: "2026-07-28T03:00:00.000Z",
    type: "assistant",
    sessionId: "claude-session",
    uuid: "row-1",
    message: {
      id: "claude-message",
      model: "claude-sonnet-4",
      usage: {
        input_tokens: 100,
        output_tokens: 20,
        cache_read_input_tokens: 500,
        cache_creation_input_tokens: 30,
      },
    },
  };
  await writeFile(firstPath, JSON.stringify(repeated));
  await writeFile(
    secondPath,
    [
      JSON.stringify(repeated),
      JSON.stringify({
        ...repeated,
        timestamp: "2026-07-28T03:02:00.000Z",
        uuid: "row-2",
        message: {
          ...repeated.message,
          id: "claude-message-2",
          usage: {
            input_tokens: 50,
            output_tokens: 10,
            cache_read_input_tokens: 200,
            cache_creation_input_tokens: 0,
          },
        },
      }),
    ].join("\n"),
  );

  const events = await buildDailyUsageEvents({
    claudeFiles: [firstPath, secondPath],
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].totalTokens, 910);
});

test("Claude cache writes preserve five-minute and one-hour TTL buckets", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-claude-ttl-"));
  const filePath = path.join(directory, "session.jsonl");
  await writeFile(
    filePath,
    JSON.stringify({
      timestamp: "2026-07-28T03:00:00.000Z",
      type: "assistant",
      sessionId: "claude-ttl-session",
      message: {
        id: "claude-ttl-message",
        model: "claude-sonnet-4",
        usage: {
          input_tokens: 100,
          output_tokens: 20,
          cache_read_input_tokens: 500,
          cache_creation_input_tokens: 300,
          cache_creation: {
            ephemeral_5m_input_tokens: 200,
            ephemeral_1h_input_tokens: 100,
          },
        },
      },
    }),
  );

  const events = await buildDailyUsageEvents({ claudeFiles: [filePath] });
  assert.equal(events.length, 1);
  assert.equal(events[0].cacheWriteTokens, 300);
  assert.equal(events[0].cacheWrite5mTokens, 200);
  assert.equal(events[0].cacheWrite1hTokens, 100);
  assert.equal(events[0].totalTokens, 920);
});

test("Codex parser and daily builder clamp underreported total_tokens to at least input plus output", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "token-codex-floor-"));
  const underreportedPath = path.join(directory, "underreported.jsonl");
  const largerPath = path.join(directory, "larger.jsonl");

  await writeFile(
    underreportedPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T01:00:00.000Z",
        type: "session_meta",
        payload: { id: "session-underreported", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:00:01.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6-sol" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:01:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 600,
              output_tokens: 100,
              total_tokens: 400,
            },
            last_token_usage: {
              input_tokens: 600,
              output_tokens: 100,
              total_tokens: 400,
            },
          },
        },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T01:02:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 900,
              output_tokens: 150,
              total_tokens: 800,
            },
          },
        },
      }),
    ].join("\n"),
  );

  await writeFile(
    largerPath,
    [
      JSON.stringify({
        timestamp: "2026-07-28T02:00:00.000Z",
        type: "session_meta",
        payload: { id: "session-larger", model_provider: "openai" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T02:00:01.000Z",
        type: "turn_context",
        payload: { model: "gpt-5.6-sol" },
      }),
      JSON.stringify({
        timestamp: "2026-07-28T02:01:00.000Z",
        type: "event_msg",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: {
              input_tokens: 300,
              output_tokens: 50,
              total_tokens: 420,
            },
          },
        },
      }),
    ].join("\n"),
  );

  const parsedUnderreported = await parseCodexFile(underreportedPath);
  assert.equal(parsedUnderreported.inputTokens, 900);
  assert.equal(parsedUnderreported.outputTokens, 150);
  assert.equal(parsedUnderreported.totalTokens, 1050);

  const parsedLarger = await parseCodexFile(largerPath);
  assert.equal(parsedLarger.inputTokens, 300);
  assert.equal(parsedLarger.outputTokens, 50);
  assert.equal(parsedLarger.totalTokens, 420);

  const events = await buildDailyUsageEvents({
    codexFiles: [underreportedPath, largerPath],
  });
  assert.equal(events.length, 2);
  const clampedEvent = events.find((event) => event.inputTokens === 900);
  const preservedEvent = events.find((event) => event.inputTokens === 300);
  assert.ok(clampedEvent);
  assert.equal(clampedEvent.outputTokens, 150);
  assert.equal(clampedEvent.totalTokens, 1050);
  assert.ok(preservedEvent);
  assert.equal(preservedEvent.outputTokens, 50);
  assert.equal(preservedEvent.totalTokens, 420);
});
