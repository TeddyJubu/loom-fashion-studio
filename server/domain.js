import { z } from "zod";
export const modes = [
  "mockup",
  "cad",
  "fabric",
  "graphic",
  "campaign",
  "catalog",
  "avatar",
  "multiview",
];
export const generationSchema = z
  .object({
    mode: z.enum(modes),
    prompt: z.string().trim().min(8).max(2500),
    aspect: z.enum(["portrait", "square", "landscape"]).default("portrait"),
    count: z.number().int().min(1).max(4).default(1),
    referenceId: z.string().max(100).optional(),
    style: z.string().max(100).default("Studio"),
    title: z.string().max(100).optional(),
    backgroundOnly: z.boolean().default(false),
  })
  .refine(
    (body) =>
      !body.backgroundOnly ||
      (!!body.referenceId && ["campaign", "catalog"].includes(body.mode)),
    {
      message:
        "Background-only editing needs a reference in Campaign or E-commerce.",
    },
  );
export const directions = {
  mockup:
    "Fashion product mockup, single garment, professional studio product photography, fabric texture and realistic construction, neutral seamless background, no text or watermark.",
  cad: "Technical fashion flat drawing, front and back side by side, precise black line art on pure white, seam lines and construction details, no person, no shading, no labels.",
  fabric:
    "Close-up flat textile swatch, seamless repeat pattern concept, highly detailed weave and texture, even lighting, no garment, no text.",
  graphic:
    "Original print-ready graphic artwork for apparel, clean composition, isolated on plain background, no garment or mannequin.",
  campaign:
    "Fashion editorial photograph of an adult model wearing the described garment, compelling art direction, magazine-quality photography.",
  catalog:
    "E-commerce product photography of the garment, accurate silhouette and material, clean white seamless background, evenly lit, no text.",
  avatar:
    "Full-body fashion fitting reference photograph of an adult model, neutral pose, simple fitted base clothing, plain studio background.",
  multiview:
    "Fashion design contact sheet showing four consistent views of the same garment: front, three-quarter, side, back. Four equal panels, neutral background. This is a 2D concept sheet, not a 3D model.",
};
export function plainPrompt(value) {
  return value
    .replace(/^```(?:text|markdown)?\s*/i, "")
    .replace(/\s*```$/, "")
    .replace(/\*\*|__/g, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/^\s*(?:refined|enhanced|rewritten)(?: image)? prompt\s*:\s*/i, "")
    .trim();
}
export function assetTitle(prompt) {
  const clean = plainPrompt(prompt).replace(/\s+/g, " ");
  if (clean.length <= 65) return clean;
  const clipped = clean.slice(0, 62).replace(/\s+\S*$/, "");
  return `${clipped || clean.slice(0, 62)}…`;
}
export function reserveBudget(db, amount, limit) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const spent = db
      .prepare("SELECT COALESCE(SUM(amount),0) AS total FROM usage")
      .get().total;
    if (spent + amount > limit + 1e-8)
      throw Object.assign(
        new Error(
          "Workspace API budget reached. Ask the owner before increasing the cap.",
        ),
        { status: 402 },
      );
    db.prepare("INSERT INTO usage (amount,created_at) VALUES (?,?)").run(
      amount,
      new Date().toISOString(),
    );
    db.exec("COMMIT");
    return spent + amount;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
