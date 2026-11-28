import test from "node:test";
import assert from "node:assert/strict";
import { falFailure } from "./fal-errors.js";

test("a fal moderation rejection is not misreported as balance or authentication failure", () => {
  const error = falFailure(422, {
    detail: [
      {
        type: "content_policy_violation",
        input: "private reference",
        categories: ["model_moderated"],
      },
    ],
  });
  assert.equal(error.code, "content_policy_violation");
  assert.match(error.publicMessage, /content checker rejected/);
  assert.doesNotMatch(
    error.publicMessage,
    /private reference|balance|credentials|retry/,
  );
});
test("untrusted provider messages are never exposed to the browser", () => {
  const error = falFailure(500, {
    detail: "confidential provider request data",
  });
  assert.doesNotMatch(error.publicMessage, /confidential/);
  assert.match(falFailure(401).publicMessage, /credentials/);
});
