// One source of truth for provider routing and conservative spend reservations.
export const APPROVED_TEST_BUDGETS = { anthropic: 10, fal: 5 };
export const providerBudget = (budget, provider) =>
  budget.providers?.[provider] || budget;
export function canReserve(budget, provider, amount) {
  const allowance = providerBudget(budget, provider);
  return allowance.reserved + amount <= allowance.limit + 1e-8;
}
export const MODELS = {
  generation: "microsoft/mai-image-2.7/flash/text-to-image",
  edit: "microsoft/mai-image-2.7/edit",
  text: "claude-haiku-5-5",
  vector: "claude-sonnet-5-5",
};
export const RESERVATIONS = {
  generation: 0.04,
  edit: 0.15,
  protected: 0.25,
  assistant: 0.03,
  techpack: 0.1,
  vectorSketch: 0.2,
};
export function referenceEntries(body) {
  const roles = { ...body.references };
  if (!roles.base && body.referenceId) roles.base = body.referenceId;
  return ["base", "garment", "fabric", "graphic", "avatar"]
    .filter((role) => roles[role])
    .map((role) => ({ role, id: roles[role] }));
}
export function imageReservation(body) {
  const references = referenceEntries(body);
  const base = body.backgroundOnly
    ? RESERVATIONS.protected
    : references.length
      ? RESERVATIONS.edit
      : RESERVATIONS.generation;
  // Reserve per input and output area, deliberately above the normal allowance.
  return Number(
    (
      base *
      (body.resolution === "2K" ? 4 : 1) *
      (body.backgroundOnly ? 1 : Math.max(1, references.length))
    ).toFixed(2),
  );
}
