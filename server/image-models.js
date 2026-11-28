import { MODELS } from "../models.js";
import { directions } from "./domain.js";

export function referenceImageSize(width, height, resolution = "1K") {
  // MAI requires each output side >=768px. Retain the source proportions for
  // protected edits so the model's scene aligns with the original cutout.
  const scale = Math.max(768 / width, 768 / height);
  const size = {
    width: Math.max(768, Math.floor((width * scale) / 16) * 16),
    height: Math.max(768, Math.floor((height * scale) / 16) * 16),
  };
  if (size.width * size.height > 4194304)
    throw Object.assign(
      new Error(
        "This reference is too panoramic for protected editing. Crop it closer to the subject.",
      ),
      { status: 400 },
    );
  const factor =
    resolution === "2K"
      ? Math.min(2, Math.sqrt(4194304 / (size.width * size.height)))
      : 1;
  return {
    width: Math.floor((size.width * factor) / 16) * 16,
    height: Math.floor((size.height * factor) / 16) * 16,
  };
}
export function imageRequest(
  body,
  referenceUrl,
  protectedSize,
  directionOverride,
) {
  const refs = Array.isArray(referenceUrl)
    ? referenceUrl
    : referenceUrl
      ? [{ role: "base", url: referenceUrl }]
      : [];
  const roleBrief = refs
    .map((r, i) => `Image ${i + 1} is the ${r.role} reference.`)
    .join(" ");
  const instructions =
    body.operation === "change-outfit"
      ? "Replace ONLY the outfit in the base scene using the garment reference. Keep the base model's identity, pose and scene; preserve the new garment's silhouette, fabric and construction."
      : body.operation === "change-avatar"
        ? "Replace the person in the base scene with the person from the avatar reference; retain the base outfit, its construction and the setting. Preserve the avatar's recognizable appearance."
        : body.onModel ||
            (body.mode === "campaign" && refs.some((r) => r.role === "avatar"))
          ? "Show the garment worn by an adult model. If an avatar reference is supplied, use that person's recognizable appearance; use garment/fabric/graphic references for their assigned roles."
          : "Keep each reference's assigned role: base is the composition, garment is the clothing, fabric supplies its material/pattern, graphic supplies its artwork, avatar supplies the adult model's appearance.";
  const scale = body.resolution === "2K" ? 2 : 1;
  const direction =
    directionOverride ||
    (["change-outfit", "change-avatar"].includes(body.operation)
      ? "Edit the supplied base photograph. Retain its original background and setting; do not replace them with a new campaign or catalog backdrop."
      : directions[body.mode]);
  const shape = body.mode === "multiview" ? "square" : body.aspect;
  const size =
    shape === "portrait"
      ? { width: 768 * scale, height: 1024 * scale }
      : shape === "landscape"
        ? { width: 1024 * scale, height: 768 * scale }
        : { width: 1024 * scale, height: 1024 * scale };
  const input = {
    prompt: body.backgroundOnly
      ? `Change ONLY the background setting in this photograph to: ${body.prompt}. Art direction for the background: ${body.style}. Keep the photographed subject in EXACTLY the same position, scale, pose and framing. Do not move, relight, redraw or add any person, garment, limbs, accessories or footwear. Preserve every garment construction detail. The original subject will be composited over this edit; only the surrounding scene is used.`
      : `${direction} ${roleBrief} ${instructions} Art direction: ${body.style}. ${body.prompt}`,
    image_size: body.backgroundOnly ? protectedSize : size,
    resolution: body.resolution || "1K",
    output_format: "png",
    background:
      body.transparent && body.mode === "graphic" ? "transparent" : "opaque",
  };
  if (refs.length) input.image_urls = refs.map((r) => r.url);
  return { endpoint: refs.length ? MODELS.edit : MODELS.generation, input };
}
