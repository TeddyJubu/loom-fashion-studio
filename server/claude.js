import { z } from "zod";

// Use the supported JSON Schema subset without the old beta SDK helper, which
// demotes enum/const constraints to descriptions. Zod still validates bounds
// and cross-field rules after the response.
function outputSchema(schema) {
  const allowed = new Set([
    "type",
    "enum",
    "const",
    "required",
    "additionalProperties",
    "description",
    "title",
    "default",
    "$ref",
  ]);
  const result = Object.fromEntries(
    Object.entries(schema).filter(([key]) => allowed.has(key)),
  );
  for (const key of ["properties", "$defs"])
    if (schema[key])
      result[key] = Object.fromEntries(
        Object.entries(schema[key]).map(([name, value]) => [
          name,
          outputSchema(value),
        ]),
      );
  if (schema.items) result.items = outputSchema(schema.items);
  if (schema.type === "array" && [0, 1].includes(schema.minItems))
    result.minItems = schema.minItems;
  for (const key of ["anyOf", "allOf"])
    if (schema[key]) result[key] = schema[key].map(outputSchema);
  return result;
}

const failure = (message, status = 502) =>
  Object.assign(new Error(message), { status, publicMessage: true });

export function createClaudeRequester({ client, model, reserve }) {
  let busy = false;
  return async function askClaude(
    content,
    maxTokens,
    reservation,
    schema,
    policy = {},
  ) {
    if (!client) throw failure("Claude is not configured on the server.", 503);
    if (busy) throw failure("Claude is busy. Try again in a moment.", 429);
    busy = true;
    try {
      const format = schema
        ? { type: "json_schema", schema: outputSchema(z.toJSONSchema(schema)) }
        : null;
      const input = {
        model: policy.model || model,
        thinking: { type: policy.effort ? "adaptive" : "disabled" },
        messages: [{ role: "user", content }],
        ...(format || policy.effort
          ? {
              output_config: {
                ...(format ? { format } : {}),
                ...(policy.effort ? { effort: policy.effort } : {}),
              },
            }
          : {}),
      };
      const options =
        format || policy.timeout
          ? {
              ...(format
                ? { headers: { "anthropic-version": "2026-10-21" } }
                : {}),
              ...(policy.timeout ? { timeout: policy.timeout } : {}),
            }
          : undefined;
      const count = await client.messages.countTokens(input, options);
      if (count.input_tokens > 16000)
        throw failure(
          "Reference is too large. Choose a smaller image or shorter prompt.",
          400,
        );
      reserve(reservation);
      const result = await client.messages.create(
        {
          ...input,
          max_tokens: maxTokens,
        },
        options,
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
