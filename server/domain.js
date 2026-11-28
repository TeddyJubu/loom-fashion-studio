import { z } from "zod";
import { referenceEntries } from "../models.js";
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
    references: z
      .object({
        base: z.string().max(100).optional(),
        garment: z.string().max(100).optional(),
        fabric: z.string().max(100).optional(),
        graphic: z.string().max(100).optional(),
        avatar: z.string().max(100).optional(),
      })
      .default({}),
    resolution: z.enum(["1K", "2K"]).default("1K"),
    transparent: z.boolean().default(false),
    onModel: z.boolean().default(false),
    operation: z
      .enum(["create", "change-outfit", "change-avatar"])
      .default("create"),
    techpack: z
      .object({
        packId: z.string().min(1).max(100),
        sectionId: z.string().min(1).max(100),
      })
      .optional(),
  })
  .refine(
    (body) =>
      !body.backgroundOnly ||
      (referenceEntries(body).length === 1 &&
        ["campaign", "catalog"].includes(body.mode) &&
        !body.onModel &&
        body.operation === "create"),
    {
      message:
        "Background-only editing needs exactly one reference in Campaign or E-commerce, without an on-model or swap action.",
    },
  )
  .superRefine((body, ctx) => {
    const refs = Object.fromEntries(
      referenceEntries(body).map((r) => [r.role, r.id]),
    );
    if (
      body.referenceId &&
      body.references.base &&
      body.referenceId !== body.references.base
    )
      ctx.addIssue({ code: "custom", message: "Conflicting base references." });
    if (
      body.operation !== "create" &&
      !["campaign", "catalog"].includes(body.mode)
    )
      ctx.addIssue({
        code: "custom",
        message: "Outfit/avatar changes belong in Campaign or E-commerce.",
      });
    if (body.operation === "change-outfit" && !(refs.base && refs.garment))
      ctx.addIssue({
        code: "custom",
        message: "Change outfit needs a base scene and a garment reference.",
      });
    if (body.operation === "change-avatar" && !(refs.base && refs.avatar))
      ctx.addIssue({
        code: "custom",
        message: "Change avatar needs a base scene and an avatar reference.",
      });
    if (body.mode === "multiview" && !(refs.base || refs.garment))
      ctx.addIssue({
        code: "custom",
        message: "Choose a garment reference before generating rotation views.",
      });
  });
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
    "Create an EXACT 2 by 2 grid of four equal square panels with NO gutters, borders, captions or text. The same SINGLE garment centered fully within every panel, consistent scale and lighting on plain white. Top left: FRONT (0 degrees). Top right: RIGHT SIDE (90 degrees). Bottom left: BACK (180 degrees). Bottom right: LEFT SIDE (270 degrees). Do not put multiple views in any panel. This sheet will be cut into four frames for an interactive 2D turntable, not a 3D model.",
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
export function reserveBudget(db, amount, limit, ownerId) {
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
    if (ownerId)
      db.prepare(
        "INSERT INTO usage (amount,created_at,owner_id) VALUES (?,?,?)",
      ).run(amount, new Date().toISOString(), ownerId);
    else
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
