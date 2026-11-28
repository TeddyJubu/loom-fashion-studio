import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

const failure = (message, status = 502) =>
  Object.assign(new Error(message), { status, publicMessage: true });

export function createClaudeRequester({ client, model, reserve }) {
  let busy = false;
  return async function askClaude(content, maxTokens, reservation, schema) {
    if (!client) throw failure("Claude is not configured on the server.", 503);
    if (busy) throw failure("Claude is busy. Try again in a moment.", 429);
    busy = true;
    try {
      // The installed SDK's schema helper also removes unsupported JSON Schema
      // constraints. Keep local Zod validation after the constrained response.
      const format = schema
        ? { type: "json_schema", schema: betaZodOutputFormat(schema).schema }
        : null;
      const count = await client.messages.countTokens({
        model,
        messages: [
          {
            role: "user",
            content: format
              ? [
                  ...content,
                  { type: "text", text: JSON.stringify(format.schema) },
                ]
              : content,
          },
        ],
      });
      if (count.input_tokens > 16000)
        throw failure(
          "Reference is too large. Choose a smaller image or shorter prompt.",
          400,
        );
      reserve(reservation);
      const result = await client.messages.create(
        {
          model,
          max_tokens: maxTokens,
          thinking: { type: "disabled" },
          messages: [{ role: "user", content }],
          ...(format ? { output_config: { format } } : {}),
        },
        format ? { headers: { "anthropic-version": "2026-10-21" } } : undefined,
      );
      if (result.stop_reason === "max_tokens")
        throw failure(
          "Claude could not finish this response. Use fewer sections or shorter notes. Reservation retained; no automatic retry was made.",
        );
      if (result.stop_reason === "refusal")
        throw failure(
          "Claude declined this request. Review the brief before submitting another request. Reservation retained; no automatic retry was made.",
        );
      const answer = result.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");
      if (!answer.trim())
        throw failure(
          "Claude returned no text. Reservation retained; no automatic retry was made.",
        );
      return answer;
    } finally {
      busy = false;
    }
  };
}
