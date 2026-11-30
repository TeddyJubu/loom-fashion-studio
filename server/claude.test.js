import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { createClaudeRequester } from "./claude.js";

const content = [
  { type: "text", text: "Draft the selected garment sections." },
];
function harness() {
  const requests = [],
    counts = [],
    countOptions = [],
    reservations = [];
  const state = {
    tokens: 100,
    result: {
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"summary":"Review with factory"}' }],
    },
  };
  const ask = createClaudeRequester({
    model: "claude-haiku-5-5",
    reserve: (amount) => reservations.push(amount),
    client: {
      messages: {
        countTokens: async (body, options) => {
          counts.push(body);
          countOptions.push(options);
          return { input_tokens: state.tokens };
        },
        create: async (body, options) => {
          requests.push({ body, options });
          if (state.result instanceof Error) throw state.result;
          return state.result;
        },
      },
    },
  });
  return { ask, state, requests, counts, countOptions, reservations };
}

test("structured Claude requests constrain JSON while counting the schema and retaining local bounds", async () => {
  const h = harness();
  const schema = z.object({
    summary: z.string().max(3000),
    sections: z
      .array(
        z.object({
          title: z.enum(["Overview", "Size specification"]),
          kind: z.literal("draft"),
        }),
      )
      .min(1),
  });
  assert.equal(
    await h.ask(content, 4500, 0.1, schema),
    '{"summary":"Review with factory"}',
  );
  const { body, options } = h.requests[0];
  assert.equal(body.output_config.format.type, "json_schema");
  assert.equal(body.output_config.format.schema.additionalProperties, false);
  assert.equal(
    body.output_config.format.schema.properties.summary.type,
    "string",
  );
  assert.deepEqual(body.output_config.format.schema.required, [
    "summary",
    "sections",
  ]);
  assert.equal(
    body.output_config.format.schema.properties.sections.minItems,
    1,
  );
  assert.deepEqual(
    body.output_config.format.schema.properties.sections.items.properties.title
      .enum,
    ["Overview", "Size specification"],
  );
  assert.equal(
    body.output_config.format.schema.properties.sections.items.properties.kind
      .const,
    "draft",
  );
  assert.equal(options.headers["anthropic-version"], "2026-10-21");
  assert.equal(body.thinking.type, "disabled");
  const { max_tokens, ...countedInput } = body;
  assert.deepEqual(h.counts[0], countedInput);
  assert.deepEqual(h.countOptions[0], options);
  assert.deepEqual(body.messages[0].content, content);
  assert.deepEqual(h.reservations, [0.1]);
  assert.throws(() =>
    schema.parse({
      summary: "x".repeat(3001),
      sections: [{ title: "Overview", kind: "draft" }],
    }),
  );
});

test("uncertain Claude failures retain one reservation without resubmitting and release the busy gate", async () => {
  const h = harness();
  h.state.result = new Error("Upstream disconnected");
  await assert.rejects(h.ask(content, 1000, 0.1), /Upstream disconnected/);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.reservations, [0.1]);
  h.state.result = {
    stop_reason: "end_turn",
    content: [{ type: "text", text: "A new explicit request" }],
  };
  assert.equal(await h.ask(content, 1000, 0.1), "A new explicit request");
  assert.equal(h.requests[1].body.output_config, undefined);
});

test("precision vision may use a stronger reasoning model without changing ordinary Claude requests", async () => {
  const h = harness();
  const schema = z.object({ summary: z.string() });
  await h.ask(content, 14000, 0.2, schema, {
    model: "claude-sonnet-5-5",
    effort: "high",
    timeout: 180000,
  });
  assert.equal(h.counts[0].model, "claude-sonnet-5-5");
  assert.equal(h.requests[0].body.model, "claude-sonnet-5-5");
  assert.equal(h.requests[0].body.thinking.type, "adaptive");
  assert.equal(h.requests[0].body.output_config.effort, "high");
  assert.equal(h.requests[0].body.max_tokens, 14000);
  assert.equal(h.requests[0].options.timeout, 180000);
  await h.ask(content, 1000, 0.03);
  assert.equal(h.requests[1].body.model, "claude-haiku-5-5");
  assert.equal(h.requests[1].body.thinking.type, "disabled");
  assert.deepEqual(h.reservations, [0.2, 0.03]);
});

test("over-limit inputs do not reserve spend; truncated, refused and empty replies explain retained reservations", async () => {
  const h = harness();
  h.state.tokens = 16001;
  await assert.rejects(h.ask(content, 1000, 0.1), (e) => e.status === 400);
  assert.deepEqual(h.reservations, []);
  assert.deepEqual(h.requests, []);
  h.state.tokens = 100;
  for (const result of [
    { stop_reason: "max_tokens", content: [{ type: "text", text: "partial" }] },
    { stop_reason: "refusal", content: [] },
    { stop_reason: "end_turn", content: [] },
  ]) {
    h.state.result = result;
    await assert.rejects(
      h.ask(content, 1000, 0.1),
      (e) =>
        e.status === 502 &&
        e.publicMessage &&
        /Reservation retained; no automatic retry/.test(e.message),
    );
  }
  assert.equal(h.requests.length, 3);
  assert.equal(h.reservations.length, 3);
});
