import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MODELS, RESERVATIONS, referenceEntries } from "../models.js";
import {
  PACK_PAGES,
  PACK_VISUALS,
  defaultTable,
  packDocument,
  packTextReservation,
} from "../techpack.js";

const text = (n) => z.string().trim().max(n);
const key = z.string().min(1).max(100);
const garment = z.object({
  id: key,
  assetId: key,
  name: text(100).min(1),
  category: text(100).default(""),
  construction: text(1000).default(""),
  fabric: text(500).default(""),
  notes: text(1000).default(""),
});
export const tableSchema = z
  .object({
    columns: z.array(text(80).min(1)).min(1).max(8),
    rows: z.array(z.array(text(300)).max(8)).max(30),
  })
  .refine((t) => t.rows.every((row) => row.length === t.columns.length), {
    message: "Every table row must match its column count.",
  });
const image = z.object({ assetId: key, caption: text(140).default("") });
const config = z.object({
  fit: text(100),
  market: text(100),
  sampleSize: text(20),
  notes: text(2000),
});
const section = z.object({
  id: key,
  title: text(100).min(1),
  content: text(5000).default(""),
  garmentId: text(100).default(""),
  table: tableSchema.optional(),
  images: z.array(image).max(4).default([]),
});
export const packInput = z
  .object({
    assetId: key.optional(),
    assetIds: z.array(key).min(1).max(4).optional(),
    title: text(100).min(1),
    pages: z.array(z.enum(PACK_PAGES)).min(1).max(9),
    fit: text(100).default("Regular"),
    market: text(100).default("Unisex / international"),
    sampleSize: text(20).default("M"),
    notes: text(2000).default(""),
    garments: z.array(garment).max(8).default([]),
  })
  .superRefine((b, c) => {
    const ids = sourceIds(b);
    if (!ids.length || ids.length > 4)
      c.addIssue({
        code: "custom",
        message: "Select one to four source images.",
      });
    if (new Set(b.pages).size !== b.pages.length)
      c.addIssue({
        code: "custom",
        message:
          "Select each draft section once; extra pages can be added in the editor.",
      });
    if (b.assetId && b.assetIds && b.assetId !== b.assetIds[0])
      c.addIssue({ code: "custom", message: "Conflicting primary garment." });
    if (b.garments.some((g) => !ids.includes(g.assetId)))
      c.addIssue({
        code: "custom",
        message: "Every garment must use a selected source.",
      });
    if (new Set(b.garments.map((g) => g.id)).size !== b.garments.length)
      c.addIssue({
        code: "custom",
        message: "Garment identifiers must be unique.",
      });
  });
export const editPackSchema = z
  .object({
    expectedVersion: z.number().int().nonnegative(),
    title: text(100).min(1),
    summary: text(3000),
    config: config.optional(),
    garments: z.array(garment).max(8),
    sections: z.array(section).min(1).max(24),
  })
  .refine(
    (p) => new Set(p.sections.map((s) => s.id)).size === p.sections.length,
    { message: "Section identifiers must be unique." },
  );
export const sourceIds = (b) => [
  ...new Set(b.assetIds || (b.assetId ? [b.assetId] : [])),
];
const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status, publicMessage: true });
export function parseModelJSON(answer, schema) {
  try {
    return schema.parse(
      JSON.parse(
        answer
          .trim()
          .replace(/^```(?:json)?\s*/, "")
          .replace(/\s*```$/, ""),
      ),
    );
  } catch (error) {
    console.warn(
      "Claude output validation failed",
      error instanceof z.ZodError
        ? error.issues.map((i) => ({ code: i.code, path: i.path.join(".") }))
        : "invalid JSON",
    );
    throw fail(
      "The model returned an invalid draft. No automatic retry was made; reservation retained.",
      502,
    );
  }
}
export function illustrationTarget(pack, body) {
  if (!pack) throw fail("Tech pack not found.", 404);
  const doc = packDocument(pack),
    s = doc.sections.find((s) => s.id === body.techpack.sectionId),
    visual = PACK_VISUALS[s?.title];
  const refs = referenceEntries(body);
  if (!s || !visual)
    throw fail("Choose an illustrated section in this tech pack.");
  if (s.images.length >= 4)
    throw fail(
      "Remove an illustration before adding another (four per section).",
    );
  if (
    body.count !== 1 ||
    refs.length !== 1 ||
    !doc.sources.some((s) => s.id === refs[0].id) ||
    body.mode !== visual.mode ||
    body.backgroundOnly ||
    body.onModel ||
    body.transparent ||
    body.operation !== "create"
  )
    throw fail(
      "A pack illustration needs one selected source, one output and the matching illustration mode.",
    );
  return { ...visual, title: s.title };
}
export function attachIllustration(pack, sectionId, asset) {
  const doc = packDocument(pack);
  return {
    ...doc,
    version: doc.version + 1,
    updatedAt: new Date().toISOString(),
    sections: doc.sections.map((s) =>
      s.id === sectionId
        ? {
            ...s,
            images: [
              ...s.images,
              {
                assetId: asset.id,
                url: asset.url,
                caption: `${s.title} — AI interpretation; verify against sample.`,
              },
            ],
          }
        : s,
    ),
  };
}

export function installTechPacks(
  app,
  { all, get, put, source, imageBlock, askClaude },
) {
  const structured = async (content, tokens, reservation, schema) =>
    parseModelJSON(
      await askClaude(content, tokens, reservation, schema),
      schema,
    );
  const find = (id) => {
    const p = get("packs", id);
    if (!p) throw fail("Tech pack not found.", 404);
    return packDocument(p);
  };
  const pending = (id) =>
    all("jobs").filter(
      (j) =>
        j.techpack?.packId === id && ["queued", "running"].includes(j.status),
    );
  const prepare = (raw) => {
    const b = packInput.parse(raw),
      assets = sourceIds(b).map((id) => source(id));
    return { b, assets };
  };
  const create = (b, assets, draft) =>
    put("packs", {
      id: randomUUID(),
      version: 1,
      title: b.title,
      summary:
        draft?.summary ||
        "Production draft. All details, measurements and material properties require sample verification.",
      assetId: assets[0].id,
      assetUrl: assets[0].url,
      sources: assets.map(({ id, url, title }) => ({ id, url, title })),
      garments: b.garments,
      config: { ...config.parse(b), pages: b.pages },
      provider: draft ? MODELS.text : "manual",
      createdAt: new Date().toISOString(),
      sections: b.pages.map((title) => {
        const s = draft?.sections.find((s) => s.title === title);
        return {
          id: randomUUID(),
          title,
          content:
            s?.content ||
            "TBD — review with your factory. Do not infer measured specifications from an image.",
          table: s?.table || defaultTable(title),
          images: [],
          garmentId: "",
        };
      }),
    });
  app.post("/api/techpacks/quote", (req, res) => {
    const { b } = prepare(req.body);
    res.json({
      draft: packTextReservation(sourceIds(b).length),
      analysis: packTextReservation(sourceIds(b).length),
      illustration1K: RESERVATIONS.edit,
      illustration2K: RESERVATIONS.edit * 4,
    });
  });
  app.post("/api/techpacks/local", (req, res) => {
    const { b, assets } = prepare(req.body);
    res.status(201).json(create(b, assets));
  });
  app.post("/api/techpacks/analyze", async (req, res) => {
    const b = z
        .object({ assetIds: z.array(key).min(1).max(4) })
        .parse(req.body),
      ids = [...new Set(b.assetIds)];
    const assets = ids.map((id) => source(id));
    const content = await Promise.all(assets.map(imageBlock));
    content.push({
      type: "text",
      text: `Analyze the garment inventory in these images in order: ${JSON.stringify(assets.map((a) => ({ assetId: a.id, title: a.title })))}. Multiple views of the same garment should be one inventory item. Return JSON only: {"garments":[{"assetId":"one supplied ID","name":"short name","category":"category","construction":"visible details; mark inferred details PROPOSED","fabric":"appearance only, composition UNKNOWN","notes":"uncertainties / information needed"}]}. At most eight garments. No verified composition, weights or measurements can be inferred from images.`,
    });
    const result = await structured(
      content,
      2200,
      packTextReservation(ids.length),
      z.object({
        garments: z
          .array(garment.omit({ id: true }))
          .min(1)
          .max(8),
      }),
    );
    if (result.garments.some((g) => !ids.includes(g.assetId)))
      throw fail(
        "Analysis named an unknown source. Reservation retained; no automatic retry.",
        502,
      );
    res.json({
      garments: result.garments.map((g) => ({ ...g, id: randomUUID() })),
      reviewRequired: true,
    });
  });
  app.post("/api/techpacks", async (req, res) => {
    const { b, assets } = prepare(req.body),
      profile = get("settings", "profile");
    const content = await Promise.all(assets.map(imageBlock));
    content.push({
      type: "text",
      text: `Create a fashion production DRAFT. Sources in order: ${JSON.stringify(assets.map((a) => ({ id: a.id, title: a.title, brief: a.prompt })))}. Reviewed garment inventory and configuration: ${JSON.stringify(b)}. Brand: ${profile?.brand || "Bloom"}. Brand notes: ${profile?.notes || ""}. Include exactly these sections in order: ${b.pages.join(", ")}. Return JSON only: {"summary":"string","sections":[{"title":"selected section name","content":"concise specification notes","table":{"columns":["column"],"rows":[["cell"]]}}]}. Table is optional except Size specification and Bill of materials. Maximum eight columns, thirty rows per table, 300 characters per cell. Use separate cells, not Markdown tables. Size columns: Garment, Point of measure, Sample size, Target (cm), Tolerance (cm), Status. BOM columns: Garment, Component, Material / finish, Quantity, Supplier, Status. Unknown physical measurements, tolerances, composition, weight, costs and suppliers must be TBD, never invented as verified. Mark inferred details PROPOSED / VERIFY WITH SAMPLE. Discuss ALL inventory garments. Illustration sections contain directions only; images are generated separately only when the user explicitly requests one. Maximum 1800 words.`,
    });
    const draft = await structured(
      content,
      6500,
      packTextReservation(assets.length),
      z.object({
        summary: text(3000),
        sections: z
          .array(
            z.object({
              title: z.enum(b.pages),
              content: text(5000),
              table: tableSchema.optional(),
            }),
          )
          .min(1)
          .max(9),
      }),
    );
    if (
      draft.sections.length !== b.pages.length ||
      new Set(draft.sections.map((s) => s.title)).size !== b.pages.length ||
      b.pages.some((p) => !draft.sections.some((s) => s.title === p)) ||
      draft.sections.some((s) => !b.pages.includes(s.title))
    )
      throw fail(
        "The draft did not match your section selection. Reservation retained; no automatic retry.",
        502,
      );
    res.json(create(b, assets, draft));
  });
  app.patch("/api/techpacks/:id", (req, res) => {
    const old = find(req.params.id),
      body = editPackSchema.parse(req.body);
    if (body.expectedVersion !== old.version)
      throw fail(
        "This pack changed. Reload its saved version before saving again.",
        409,
      );
    if (
      new Set(body.garments.map((g) => g.id)).size !== body.garments.length ||
      body.garments.some((g) => !old.sources.some((a) => a.id === g.assetId)) ||
      body.sections.some(
        (s) => s.garmentId && !body.garments.some((g) => g.id === s.garmentId),
      )
    )
      throw fail("Choose valid, unique garment entries from this pack.");
    for (const job of pending(old.id)) {
      const s = body.sections.find((s) => s.id === job.techpack.sectionId);
      if (!s || s.images.length >= 4)
        throw fail(
          "An illustration is running. Keep its target section and one free image slot until it finishes.",
          409,
        );
    }
    const retained = new Set(
      old.sections.flatMap((s) => s.images.map((i) => i.assetId)),
    );
    const sections = body.sections.map((s) => ({
      ...s,
      images: s.images.map((i) => {
        const a = source(i.assetId, retained.has(i.assetId));
        return { ...i, url: a.url };
      }),
    }));
    const { expectedVersion, ...patch } = body;
    res.json(
      put("packs", {
        ...old,
        ...patch,
        config: { ...old.config, ...patch.config },
        sections,
        version: old.version + 1,
        updatedAt: new Date().toISOString(),
      }),
    );
  });
  app.post("/api/techpacks/:id/assistant", async (req, res) => {
    const pack = find(req.params.id),
      b = z
        .object({ prompt: text(1500).min(3), sectionId: key })
        .parse(req.body),
      s = pack.sections.find((s) => s.id === b.sectionId);
    if (!s) throw fail("Choose a section in this pack.");
    const context = JSON.stringify({
      title: pack.title,
      summary: pack.summary,
      config: pack.config,
      garments: pack.garments,
      section: s,
    });
    if (context.length > 30000)
      throw fail(
        "This section is too large for the assistant. Shorten its notes or table first.",
      );
    const answer = await structured(
      [
        {
          type: "text",
          text: `You are Bloom, a fashion tech-pack editor. Current saved document context: ${context}\nRequest: ${b.prompt}\nReturn JSON only: {"answer":"concise practical advice","suggestedContent":"optional replacement section notes"}. Suggestions are proposals, not verified manufacturing facts. Do not claim measured dimensions, exact material composition or supplier knowledge. Do not change tables. The user must explicitly apply and save any suggestion.`,
        },
      ],
      1600,
      RESERVATIONS.assistant,
      z.object({
        answer: text(6000).min(1),
        suggestedContent: text(5000).optional(),
      }),
    );
    res.json(answer);
  });
}
