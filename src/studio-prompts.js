export const SHOT_PROMPTS = {
  campaign: {
    protected:
      "Empty sunlit editorial studio, warm textured backdrop, open foreground, no people or products.",
    creative: "Create an editorial photograph using this garment.",
  },
  catalog: {
    protected:
      "Empty off-white seamless studio backdrop, soft even lighting, clear floor, no people or products.",
    creative: "Create a clean e-commerce product photograph of this garment.",
  },
};

export function promptForProtection(mode, current, enabled) {
  const defaults = SHOT_PROMPTS[mode];
  // Change only our own prefill, never overwrite a designer's custom brief.
  return defaults && Object.values(defaults).includes(current)
    ? defaults[enabled ? "protected" : "creative"]
    : current;
}
