import {
  generateId,
  type ChatTransport,
  type UIMessage,
  type UIMessageChunk,
} from "ai";

type AssistantRequest = (
  path: string,
  options: {
    method: string;
    body: { prompt: string; purpose: string };
    signal?: AbortSignal;
  },
) => Promise<{ answer: string }>;

// Adapt Bloom's existing bounded JSON endpoint, not its provider or budget logic.
// There is deliberately no retry, regeneration, resume, or extra model call here.
export function createBloomTransport(
  request: AssistantRequest,
): ChatTransport<UIMessage> {
  return {
    async sendMessages({ messages, abortSignal }) {
      const last = messages.at(-1);
      if (last?.role !== "user") throw new Error("Write a question first.");
      const prompt = last.parts
        .filter((part) => part.type === "text")
        .map((part) => part.text)
        .join("\n")
        .trim();
      if (prompt.length < 3 || prompt.length > 3000)
        throw new Error("Use between 3 and 3,000 characters.");
      const { answer } = await request("/assistant", {
        method: "POST",
        body: { prompt, purpose: "assistant" },
        signal: abortSignal,
      });
      if (typeof answer !== "string" || !answer.trim())
        throw new Error(
          "No answer was returned. Your request has not been retried.",
        );
      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          controller.enqueue({ type: "start", messageId: generateId() });
          controller.enqueue({ type: "text-start", id: "answer" });
          controller.enqueue({
            type: "text-delta",
            id: "answer",
            delta: answer,
          });
          controller.enqueue({ type: "text-end", id: "answer" });
          controller.enqueue({ type: "finish", finishReason: "stop" });
          controller.close();
        },
      });
    },
    async reconnectToStream() {
      return null;
    },
  };
}
