import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import sharp from "sharp";
import {
  MODELS,
  RESERVATIONS,
  imageReservation,
  referenceEntries,
} from "../models.js";
import { splitRotationFrames } from "./rotation.js";
import { workspaceMediaUrls } from "./media.js";
import { packDocument } from "../techpack.js";
import {
  installTechPacks,
  illustrationTarget,
  attachIllustration,
} from "./tech-packs.js";
import { imageRequest, referenceImageSize } from "./image-models.js";
import { falFailure } from "./fal-errors.js";
import { compositeProtectedSubject } from "./composite.js";
import { createStore } from "./store.js";
import { installAccounts } from "./accounts.js";
import { installWorkspace } from "./workspace.js";
import {
  generationSchema,
  reserveBudget,
  plainPrompt,
  assetTitle,
} from "./domain.js";

const dataDir = path.resolve(process.env.DATA_DIR || "data");
fs.mkdirSync(path.join(dataDir, "media"), { recursive: true });
const db = new DatabaseSync(path.join(dataDir, "studio.sqlite"));
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS collections(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS packs(id TEXT PRIMARY KEY,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL);`);
db.exec(
  "CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,body TEXT NOT NULL)",
);
const store = createStore(db);
const { all, get, put, owner, withOwner, raw } = store;
const ledger = process.env.USAGE_DB
  ? new DatabaseSync(path.resolve(process.env.USAGE_DB))
  : db;
ledger.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL)",
);
if (
  !ledger
    .prepare("PRAGMA table_info(usage)")
    .all()
    .some((column) => column.name === "owner_id")
)
  ledger.exec(
    "ALTER TABLE usage ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'guest'",
  );
const savedProfile = get("settings", "profile");
if (savedProfile?.brand === "Loom studio")
  put("settings", { ...savedProfile, brand: "Bloom studio" });
// A saved document keeps its source even if the gallery entry is removed.
for (const pack of raw("packs").filter((p) => !p.assetUrl))
  withOwner(pack.ownerId || "guest", () => {
    const asset = get("assets", pack.assetId);
    const file = ["png", "jpeg", "webp"]
      .map((ext) => `${path.basename(pack.assetId)}.${ext}`)
      .find((name) => fs.existsSync(path.join(dataDir, "media", name)));
    if (asset || file)
      put("packs", { ...pack, assetUrl: asset?.url || `/media/${file}` });
  });
for (const job of raw("jobs").filter((j) =>
  ["queued", "running"].includes(j.status),
))
  withOwner(job.ownerId || "guest", () =>
    put("jobs", {
      ...get("jobs", job.id),
      status: "failed",
      error:
        "Server restarted during generation. The reserved budget is retained; check provider history before retrying.",
    }),
  );
const budget = Number(process.env.API_BUDGET_USD || 8);
if (!Number.isFinite(budget) || budget < 0 || budget > 8)
  throw new Error(
    "API_BUDGET_USD must be between 0 and 8. Raising the approved $8 total cap requires explicit owner permission and a code change.",
  );
const app = express();
// Deliberately submit exactly once. The fal SDK retries queue POSTs even when
// its global retry setting is zero, which is inappropriate for a strict cap.
async function falJson(url, options = {}) {
  const u = new URL(url);
  if (u.origin !== "https://queue.fal.run")
    throw new Error("Unexpected fal queue URL");
  const response = await fetch(u, {
    ...options,
    headers: {
      Authorization: `Key ${process.env.FAL_KEY}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok)
    throw falFailure(response.status, await response.json().catch(() => null));
  return response.json();
}
async function runFal(endpoint, input, jobId) {
  const ticket = await falJson(`https://queue.fal.run/${endpoint}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  const current = get("jobs", jobId);
  put("jobs", {
    ...current,
    requestIds: [...(current.requestIds || []), ticket.request_id],
  });
  const started = Date.now();
  while (Date.now() - started < 8 * 60 * 1000) {
    const status = await falJson(ticket.status_url);
    if (status.status === "COMPLETED") {
      if (status.error) throw new Error("fal generation failed");
      return { data: await falJson(ticket.response_url) };
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error(
    "fal generation timed out; do not retry until checking provider history",
  );
}
app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site")
    return res
      .status(403)
      .json({ error: "Cross-site requests are not allowed." });
  if (req.method !== "GET" && req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host)
        return res
          .status(403)
          .json({ error: "Cross-origin requests are not allowed." });
    } catch {
      return res.status(403).json({ error: "Invalid request origin." });
    }
  }
  next();
});
installAccounts(app, { db, ledger, store, dataDir });
app.use("/media", (req, res, next) => {
  if (!workspaceMediaUrls(all("assets"), all("packs")).has(`/media${req.path}`))
    return res.sendStatus(404);
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
app.use(
  "/media",
  express.static(path.join(dataDir, "media"), {
    setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
  }),
);
app.get("/api/state", (req, res) =>
  res.json({
    account: req.account,
    reports: all("reports"),
    assets: all("assets")
      .filter((a) => !a.deleted)
      .map((a) =>
        a.placement
          ? {
              ...a,
              compositionSources: {
                base: layerSnapshot(a.referenceId),
                graphic: layerSnapshot(a.placement.graphicId),
              },
            }
          : a,
      ),
    jobs: all("jobs"),
    collections: all("collections"),
    orders: all("orders"),
    feedback: all("feedback"),
    shares: all("shares").map(({ snapshot, assetIds, ...share }) => share),
    packs: all("packs").map(packDocument),
    profile: get("settings", "profile") || {
      id: "profile",
      name: "Syeed",
      brand: "Bloom studio",
      notes: "",
    },
    budget: {
      limit: budget,
      reserved: ledger
        .prepare("SELECT COALESCE(SUM(amount),0) AS total FROM usage")
        .get().total,
    },
    providers: {
      fal: !!process.env.FAL_KEY,
      claude: !!process.env.ANTHROPIC_API_KEY,
      models: MODELS,
    },
  }),
);
app.post("/api/profile", (req, res) => {
  const body = z
    .object({
      name: z.string().max(100),
      brand: z.string().max(100),
      notes: z.string().max(1500),
      business: z.string().max(200).default(""),
      bio: z.string().max(700).default(""),
      website: z
        .string()
        .max(300)
        .refine(
          (value) => !value || /^https:\/\//i.test(value),
          "Use an https:// website.",
        )
        .default(""),
      logoAssetId: z.string().nullable().default(null),
    })
    .parse(req.body);
  if (body.logoAssetId && !get("assets", body.logoAssetId))
    return res
      .status(400)
      .json({ error: "Choose an image from your workspace." });
  res.json(put("settings", { ...body, id: "profile" }));
});
app.post("/api/collections", (req, res) => {
  const body = z
    .object({ name: z.string().trim().min(1).max(80) })
    .parse(req.body);
  res.json(
    put("collections", {
      id: randomUUID(),
      ...body,
      createdAt: new Date().toISOString(),
    }),
  );
});
app.patch("/api/assets/:id", (req, res) => {
  const asset = get("assets", req.params.id);
  if (!asset) return res.status(404).json({ error: "Asset not found." });
  const patch = z
    .object({
      favorite: z.boolean().optional(),
      title: z.string().min(1).max(100).optional(),
      collectionId: z.string().nullable().optional(),
      kind: z
        .enum(["base", "garment", "fabric", "graphic", "avatar"])
        .optional(),
    })
    .parse(req.body);
  if (patch.collectionId && !get("collections", patch.collectionId))
    return res.status(400).json({ error: "Collection not found." });
  res.json(put("assets", { ...asset, ...patch }));
});
app.delete("/api/assets/:id", (req, res) => {
  const asset = get("assets", req.params.id);
  if (asset) put("assets", { ...asset, deleted: true });
  res.json({ ok: true });
});
app.post("/api/uploads", async (req, res) => {
  const body = z
    .object({
      name: z.string().max(100),
      data: z.string().max(11500000),
      kind: z
        .enum(["base", "garment", "fabric", "graphic", "avatar"])
        .default("base"),
      parentId: z.string().max(100).optional(),
      placement: z
        .object({
          graphicId: z.string().max(100).optional(),
          text: z.string().max(300),
          x: z.number().min(0).max(100),
          y: z.number().min(0).max(100),
          scale: z.number().min(5).max(100),
          rotation: z.number().min(-180).max(180),
          fontSize: z.number().min(8).max(200),
          color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
          textX: z.number().min(0).max(100).default(50),
          textY: z.number().min(0).max(100).default(75),
        })
        .optional(),
    })
    .parse(req.body);
  if (body.parentId) source(body.parentId, true);
  if (body.placement?.graphicId) source(body.placement.graphicId, true);
  const match = body.data.match(
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/,
  );
  if (!match)
    return res
      .status(400)
      .json({ error: "Choose a PNG, JPEG, or WebP image." });
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > 8 * 1024 * 1024)
    return res.status(413).json({ error: "Images must be under 8 MB." });
  const valid =
    match[1] === "png"
      ? buffer
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : match[1] === "jpeg"
        ? buffer[0] === 255 && buffer[1] === 216
        : buffer.toString("ascii", 0, 4) === "RIFF" &&
          buffer.toString("ascii", 8, 12) === "WEBP";
  if (!valid)
    return res
      .status(400)
      .json({ error: "Image data does not match its file type." });
  try {
    await sharp(buffer, { limitInputPixels: 16000000 }).metadata();
  } catch {
    return res.status(400).json({
      error:
        "Choose a valid image no larger than 16 megapixels. Resize large photos before uploading.",
    });
  }
  const id = randomUUID(),
    file = `${id}.${match[1]}`;
  fs.writeFileSync(path.join(dataDir, "media", file), buffer);
  res.json(
    put("assets", {
      id,
      title: body.name,
      mode: "upload",
      url: `/media/${file}`,
      createdAt: new Date().toISOString(),
      prompt: "Uploaded reference",
      favorite: false,
      kind: body.kind,
      referenceId: body.parentId,
      placement: body.placement,
    }),
  );
});
app.post("/api/reports", (req, res) => {
  const body = z
    .object({
      assetId: z.string(),
      message: z.string().trim().min(5).max(2000),
    })
    .parse(req.body);
  source(body.assetId);
  res.json(
    put("reports", {
      ...body,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      status: "saved",
    }),
  );
});
function layerSnapshot(id) {
  const asset = id ? get("assets", id) : null;
  if (!asset) return undefined;
  const { title, url, kind, mode } = asset;
  return { id, title, url, kind, mode };
}
function source(id, allowArchived = false) {
  const asset = get("assets", id);
  if (!asset || (asset.deleted && !allowArchived))
    throw Object.assign(
      new Error("Reference not found. Upload or select an owned image."),
      { status: 400 },
    );
  return asset;
}
async function imageBlock(asset) {
  const file = path.join(dataDir, "media", path.basename(asset.url));
  const bytes = await sharp(file, { limitInputPixels: 16000000 })
    .rotate()
    .resize({
      width: 1024,
      height: 1024,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: "image/png",
      data: bytes.toString("base64"),
    },
  };
}
async function providerImage(remote) {
  if (!remote) throw new Error("Provider returned no image.");
  const u = new URL(remote);
  if (u.protocol !== "https:") throw new Error("Invalid provider image URL");
  const response = await fetch(u, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error("Could not save the generated image.");
  return Buffer.from(await response.arrayBuffer());
}
let activeJobs = 0;
app.post("/api/generate", async (req, res) => {
  if (!process.env.FAL_KEY)
    return res
      .status(503)
      .json({ error: "fal.ai is not configured on the server." });
  if (activeJobs >= 2)
    return res
      .status(429)
      .json({ error: "Two generations are running. Wait for one to finish." });
  const body = generationSchema.parse(req.body);
  let packTarget = body.techpack
    ? illustrationTarget(get("packs", body.techpack.packId), body)
    : null;
  const references = referenceEntries(body).map((r) => ({
    ...r,
    asset: source(r.id),
  }));
  const reference = references[0]?.asset;
  let original, protectedSize;
  const referenceUrls = [];
  for (const entry of references) {
    const bytes = fs.readFileSync(
      path.join(dataDir, "media", path.basename(entry.asset.url)),
    );
    if (!original) original = bytes;
    // Bound input-image tokens while keeping the original for compositing.
    const normalized = await sharp(bytes, { limitInputPixels: 16000000 })
      .rotate()
      .resize({
        width: 1024,
        height: 1024,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer({ resolveWithObject: true });
    referenceUrls.push({
      role: entry.role,
      url: `data:image/png;base64,${normalized.data.toString("base64")}`,
    });
    if (body.backgroundOnly)
      protectedSize = referenceImageSize(
        normalized.info.width,
        normalized.info.height,
        body.resolution,
      );
  }
  if (activeJobs >= 2)
    return res
      .status(429)
      .json({ error: "Two generations are running. Wait for one to finish." });
  if (body.techpack) {
    packTarget = illustrationTarget(get("packs", body.techpack.packId), body);
    if (
      all("jobs").some(
        (j) =>
          j.techpack?.packId === body.techpack.packId &&
          j.techpack?.sectionId === body.techpack.sectionId &&
          ["queued", "running"].includes(j.status),
      )
    )
      return res.status(429).json({
        error:
          "An illustration for this section is already running. Do not resubmit it.",
      });
  }
  reserveBudget(ledger, body.count * imageReservation(body), budget, owner());
  const job = put("jobs", {
    id: randomUUID(),
    ...body,
    status: "queued",
    createdAt: new Date().toISOString(),
  });
  activeJobs++;
  res.status(202).json(job);
  (async () => {
    try {
      put("jobs", { ...job, status: "running" });
      let cutout;
      if (body.backgroundOnly) {
        const removed = await runFal(
          "fal-ai/bria/background/remove",
          {
            image_url: `data:image/${path.extname(reference.url).slice(1)};base64,${original.toString("base64")}`,
          },
          job.id,
        );
        cutout = await providerImage(removed.data.image?.url);
      }
      const assetIds = [];
      for (let i = 0; i < body.count; i++) {
        const { endpoint, input } = imageRequest(
          body,
          referenceUrls,
          protectedSize,
          packTarget?.direction,
        );
        const result = await runFal(endpoint, input, job.id);
        const remote = result.data.images?.[0]?.url;
        if (!remote)
          throw new Error(
            "Provider returned no image. The prompt may have been filtered.",
          );
        let buffer = await providerImage(remote);
        const id = randomUUID(),
          file = `${id}.png`;
        let preservation;
        if (body.backgroundOnly) {
          const composed = await compositeProtectedSubject(
            original,
            cutout,
            buffer,
          );
          buffer = composed.image;
          fs.writeFileSync(
            path.join(dataDir, "media", `${id}-mask.png`),
            composed.mask,
          );
          fs.writeFileSync(
            path.join(dataDir, "media", `${id}-background.png`),
            composed.background,
          );
          preservation = {
            method: "original-subject-pixels",
            maskUrl: `/media/${id}-mask.png`,
            backgroundUrl: `/media/${id}-background.png`,
            width: composed.width,
            height: composed.height,
            protectedPixels: composed.protectedPixels,
          };
        }
        let frames;
        if (body.mode === "multiview") {
          frames = [];
          for (const frame of await splitRotationFrames(buffer)) {
            const name = `${id}-angle-${frame.angle}.png`;
            fs.writeFileSync(path.join(dataDir, "media", name), frame.buffer);
            frames.push({ angle: frame.angle, url: `/media/${name}` });
          }
        }
        fs.writeFileSync(path.join(dataDir, "media", file), buffer);
        const savedAsset = put("assets", {
          id,
          title: body.title || assetTitle(body.prompt),
          mode: body.mode,
          prompt: body.prompt,
          url: `/media/${file}`,
          createdAt: new Date().toISOString(),
          favorite: false,
          referenceId: reference?.id,
          provider: endpoint,
          backgroundOnly: body.backgroundOnly,
          preservation,
          references: Object.fromEntries(references.map((r) => [r.role, r.id])),
          operation: body.operation,
          onModel: body.onModel,
          resolution: body.resolution,
          kind:
            body.mode === "avatar"
              ? "avatar"
              : body.mode === "fabric"
                ? "fabric"
                : body.mode === "graphic"
                  ? "graphic"
                  : "garment",
          jobId: job.id,
          frames,
          packId: body.techpack?.packId,
        });
        if (body.techpack)
          put(
            "packs",
            attachIllustration(
              get("packs", body.techpack.packId),
              body.techpack.sectionId,
              savedAsset,
            ),
          );
        assetIds.push(id);
      }
      put("jobs", { ...get("jobs", job.id), status: "completed", assetIds });
    } catch (e) {
      console.error("Generation failed:", e.status || e.name);
      put("jobs", {
        ...get("jobs", job.id),
        status: "failed",
        error: `${e.publicMessage || "Generation failed. The image was not saved."} Budget reservation retained for safety.`,
      });
    } finally {
      activeJobs--;
    }
  })();
});
const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ maxRetries: 0, timeout: 90000 })
  : null;
let claudeBusy = false;
async function askClaude(content, maxTokens, reserve) {
  if (!anthropic)
    throw Object.assign(new Error("Claude is not configured on the server."), {
      status: 503,
    });
  if (claudeBusy)
    throw Object.assign(new Error("Claude is busy. Try again in a moment."), {
      status: 429,
    });
  claudeBusy = true;
  try {
    const model = MODELS.text;
    const count = await anthropic.messages.countTokens({
      model,
      messages: [{ role: "user", content }],
    });
    if (count.input_tokens > 16000)
      throw Object.assign(
        new Error(
          "Reference is too large. Choose a smaller image or shorter prompt.",
        ),
        { status: 400 },
      );
    reserveBudget(ledger, reserve, budget, owner());
    const result = await anthropic.messages.create({
      model,
      max_tokens: maxTokens,
      thinking: { type: "disabled" },
      messages: [{ role: "user", content }],
    });
    if (result.stop_reason === "max_tokens")
      throw new Error("Claude response was too long. Try fewer pages.");
    return result.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");
  } finally {
    claudeBusy = false;
  }
}
app.post("/api/assistant", async (req, res) => {
  const body = z
    .object({
      prompt: z.string().trim().min(3).max(3000),
      purpose: z.enum(["assistant", "enhance"]).default("assistant"),
    })
    .parse(req.body);
  const answer = await askClaude(
    [
      {
        type: "text",
        text: `You are Bloom, an expert fashion design partner. ${body.purpose === "enhance" ? "Rewrite the idea as a detailed image generation prompt. Return only the prompt, under 150 words." : "Give concise, practical fashion advice. Do not claim manufacturing accuracy or access to external trend data."}\n${body.prompt}`,
      },
    ],
    1000,
    RESERVATIONS.assistant,
  );
  res.json({
    answer: body.purpose === "enhance" ? plainPrompt(answer) : answer,
    model: MODELS.text,
  });
});
installTechPacks(app, { all, get, put, source, imageBlock, askClaude });
installWorkspace(app, { db, ledger, store, dataDir });
app.use(express.static(path.resolve("dist")));
app.get("/{*path}", (req, res) =>
  res.sendFile(path.resolve("dist/index.html")),
);
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return res
      .status(400)
      .json({ error: err.issues.map((i) => i.message).join("; ") });
  console.error("Request failed:", err.status || err.name);
  res.status(err.status || 500).json({
    error:
      err.publicMessage || (err.status && err.status < 500)
        ? err.message
        : "The request could not be completed. Check provider access and try again.",
  });
});
app.listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log(`Bloom listening on port ${process.env.PORT || 3000}`),
);
