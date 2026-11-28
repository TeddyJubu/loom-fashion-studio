import test from "node:test";
import assert from "node:assert/strict";
import { SHOT_PROMPTS, promptForProtection } from "../src/studio-prompts.js";

test("switching protection replaces only conflicting system-prefilled shot prompts", () => {
  for (const mode of ["campaign", "catalog"]) {
    assert.equal(
      promptForProtection(mode, SHOT_PROMPTS[mode].protected, false),
      SHOT_PROMPTS[mode].creative,
    );
    assert.equal(
      promptForProtection(mode, SHOT_PROMPTS[mode].creative, true),
      SHOT_PROMPTS[mode].protected,
    );
    assert.equal(
      promptForProtection(mode, "My custom direction", false),
      "My custom direction",
    );
  }
});
