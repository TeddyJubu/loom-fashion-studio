// Only expose controlled messages, never provider input, headers, or raw errors.
export function falFailure(status, payload) {
  const details = Array.isArray(payload?.detail) ? payload.detail : [];
  const moderated = details.some((d) => d.type === "content_policy_violation");
  const publicMessage = moderated
    ? "The image provider's content checker rejected this request. No image was saved."
    : status === 401 || status === 403
      ? "The image provider rejected server credentials or model access."
      : status === 422
        ? "The image provider could not accept this request's settings or reference."
        : "The image provider could not complete this request.";
  return Object.assign(new Error(`fal request failed (${status})`), {
    status,
    publicMessage,
    code: moderated ? "content_policy_violation" : "provider_error",
  });
}
