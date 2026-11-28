import { MODELS } from "../models.js";
import { directions } from "./domain.js";

export function referenceImageSize(width, height) {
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
  return size;
}
export function imageRequest(body, referenceUrl, protectedSize) {
  const input = {
    prompt: body.backgroundOnly
      ? `Change ONLY the background setting in this photograph to: ${body.prompt}. Art direction for the background: ${body.style}. Keep the photographed subject in EXACTLY the same position, scale, pose and framing. Do not move, relight, redraw or add any person, garment, limbs, accessories or footwear. Preserve every garment construction detail. The original subject will be composited over this edit; only the surrounding scene is used.`
      : `${directions[body.mode]} Art direction: ${body.style}. ${body.prompt}`,
    image_size: body.backgroundOnly
      ? protectedSize
      : body.aspect === "portrait"
        ? { width: 768, height: 1024 }
        : body.aspect === "landscape"
          ? { width: 1024, height: 768 }
          : { width: 1024, height: 1024 },
    resolution: "1K",
    output_format: "png",
    background: "opaque",
  };
  if (referenceUrl) input.image_urls = [referenceUrl];
  return { endpoint: referenceUrl ? MODELS.edit : MODELS.generation, input };
}
