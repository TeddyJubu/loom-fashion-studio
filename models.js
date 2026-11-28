// One source of truth for provider routing and conservative spend reservations.
export const MODELS = {
  generation: "microsoft/mai-image-2.7/flash/text-to-image",
  edit: "microsoft/mai-image-2.7/edit",
  text: "claude-haiku-5-5",
};
export const RESERVATIONS = {
  generation: 0.04,
  edit: 0.15,
  protected: 0.25,
  assistant: 0.03,
  techpack: 0.1,
};
export function imageReservation({ referenceId, backgroundOnly }) {
  return backgroundOnly
    ? RESERVATIONS.protected
    : referenceId
      ? RESERVATIONS.edit
      : RESERVATIONS.generation;
}
