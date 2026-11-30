import assert from "node:assert/strict";
import test from "node:test";
import { createBloomTransport } from "../src/assistant-transport.ts";

const user = (text) => ({
  id: "question",
  role: "user",
  parts: [{ type: "text", text }],
});
const send = (transport, messages) =>
  transport.sendMessages({
    messages,
    chatId: "studio",
    trigger: "submit-message",
    messageId: undefined,
    abortSignal: new AbortController().signal,
  });

test("assistant preserves the scoped API request and converts one JSON answer to AI SDK UI chunks", async () => {
  const calls = [];
  const transport = createBloomTransport(async (...args) => {
    calls.push(args);
    return { answer: "Use a crisp cotton twill." };
  });
  const stream = await send(transport, [
    user("Previous question"),
    user("  Fabric for summer?  "),
  ]);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/assistant");
  assert.deepEqual(calls[0][1].body, {
    prompt: "Fabric for summer?",
    purpose: "assistant",
  });
  assert.ok(calls[0][1].signal instanceof AbortSignal);
  assert.deepEqual(
    chunks.map((chunk) => chunk.type),
    ["start", "text-start", "text-delta", "text-end", "finish"],
  );
  assert.equal(chunks[2].delta, "Use a crisp cotton twill.");
  assert.equal(await transport.reconnectToStream({ chatId: "studio" }), null);
  assert.equal(calls.length, 1);
});

test("assistant never retries a budget denial, failed provider call, or missing answer", async () => {
  for (const error of [
    new Error("Provider allowance reached"),
    new Error("Request failed"),
  ]) {
    let calls = 0;
    const transport = createBloomTransport(async () => {
      calls++;
      throw error;
    });
    await assert.rejects(
      send(transport, [user("Choose a fabric")]),
      (caught) => caught === error,
    );
    assert.equal(calls, 1);
  }
  let calls = 0;
  const transport = createBloomTransport(async () => {
    calls++;
    return { answer: "" };
  });
  await assert.rejects(
    send(transport, [user("Choose a fabric")]),
    /not been retried/,
  );
  assert.equal(calls, 1);
});

test("invalid assistant submissions make no API request", async () => {
  let calls = 0;
  const transport = createBloomTransport(async () => {
    calls++;
    return { answer: "unexpected" };
  });
  for (const messages of [
    [],
    [user(" ")],
    [user("hi")],
    [user("a".repeat(3001))],
    [{ ...user("hello"), role: "assistant" }],
  ]) {
    await assert.rejects(send(transport, messages));
  }
  assert.equal(calls, 0);
});

test("answers remain available when secure-context UUIDs are unavailable", async (context) => {
  context.mock.method(crypto, "randomUUID", () => {
    throw new Error("Unavailable over HTTP");
  });
  const stream = await send(
    createBloomTransport(async () => ({ answer: "Preserve the silhouette." })),
    [user("Keep this silhouette")],
  );
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  assert.ok(chunks[0].messageId);
  assert.equal(chunks[2].delta, "Preserve the silhouette.");
});
