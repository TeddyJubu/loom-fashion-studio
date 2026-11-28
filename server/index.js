import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { compositeProtectedSubject } from "./composite.js";
import {
  generationSchema,
  directions,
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
const all = (table) =>
  db
    .prepare(`SELECT body FROM ${table} ORDER BY rowid DESC`)
    .all()
    .map((r) => JSON.parse(r.body));
const get = (table, id) => {
  const row = db.prepare(`SELECT body FROM ${table} WHERE id=?`).get(id);
  return row ? JSON.parse(row.body) : null;
};
const put = (table, body) => {
  db.prepare(`INSERT OR REPLACE INTO ${table}(id,body) VALUES (?,?)`).run(
    body.id,
    JSON.stringify(body),
  );
  return body;
};
for (const job of all("jobs").filter((j) =>
  ["queued", "running"].includes(j.status),
))
  put("jobs", {
    ...get("jobs", job.id),
    status: "failed",
    error:
      "Server restarted during generation. The reserved budget is retained; check provider history before retrying.",
  });
const budget = Number(process.env.API_BUDGET_USD || 5);
if (!Number.isFinite(budget) || budget < 0 || budget > 5)
  throw new Error(
    "API_BUDGET_USD must be between 0 and 5. Raising the cap requires explicit owner permission and a code change.",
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
  if (!response.ok) throw new Error(`fal request failed (${response.status})`);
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
    assets: all("assets"),
    jobs: all("jobs"),
    collections: all("collections"),
    packs: all("packs"),
    profile: get("settings", "profile") || {
      id: "profile",
      name: "Syeed",
      brand: "Loom studio",
      notes: "",
    },
    budget: {
      limit: budget,
      reserved: db
        .prepare("SELECT COALESCE(SUM(amount),0) AS total FROM usage")
        .get().total,
    },
    providers: {
      fal: !!process.env.FAL_KEY,
      claude: !!process.env.ANTHROPIC_API_KEY,
    },
  }),
);
app.post("/api/profile", (req, res) => {
  const body = z
    .object({
      name: z.string().max(100),
      brand: z.string().max(100),
      notes: z.string().max(1500),
    })
    .parse(req.body);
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
    })
    .parse(req.body);
  if (patch.collectionId && !get("collections", patch.collectionId))
    return res.status(400).json({ error: "Collection not found." });
  res.json(put("assets", { ...asset, ...patch }));
});
app.delete("/api/assets/:id", (req, res) => {
  db.prepare("DELETE FROM assets WHERE id=?").run(req.params.id);
  res.json({ ok: true });
});
app.post("/api/uploads", (req, res) => {
  const body = z
    .object({ name: z.string().max(100), data: z.string().max(11500000) })
    .parse(req.body);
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
    }),
  );
});
function source(id) {
  const asset = get("assets", id);
  if (!asset)
    throw Object.assign(
      new Error("Reference not found. Upload or select an owned image."),
      { status: 400 },
    );
  return asset;
}
function imageBlock(asset) {
  const file = path.join(dataDir, "media", path.basename(asset.url));
  const ext = path.extname(file).slice(1);
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: `image/${ext === "jpg" ? "jpeg" : ext}`,
      data: fs.readFileSync(file).toString("base64"),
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
app.post("/api/generate", (req, res) => {
  if (!process.env.FAL_KEY)
    return res
      .status(503)
      .json({ error: "fal.ai is not configured on the server." });
  if (activeJobs >= 2)
    return res
      .status(429)
      .json({ error: "Two generations are running. Wait for one to finish." });
  const body = generationSchema.parse(req.body);
  const reference = body.referenceId ? source(body.referenceId) : null;
  reserveBudget(db, body.count * (reference ? 0.1 : 0.02), budget);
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
      const prompt = `${directions[body.mode]} Art direction: ${body.style}. ${body.prompt}`;
      const endpoint = reference
        ? "fal-ai/flux-kontext/dev"
        : "fal-ai/flux/schnell";
      const original = reference
        ? fs.readFileSync(
            path.join(dataDir, "media", path.basename(reference.url)),
          )
        : null;
      const referenceUrl = reference
        ? `data:image/${path.extname(reference.url).slice(1)};base64,${original.toString("base64")}`
        : null;
      let cutout;
      if (body.backgroundOnly) {
        const removed = await runFal(
          "fal-ai/bria/background/remove",
          {
            image_url: referenceUrl,
          },
          job.id,
        );
        cutout = await providerImage(removed.data.image?.url);
      }
      const assetIds = [];
      for (let i = 0; i < body.count; i++) {
        const input = body.backgroundOnly
          ? {
              prompt: `Empty photography setting, background only. Scene brief: ${body.prompt}. Art direction: ${body.style}. Keep the foreground empty for a photographed subject to be composited later. No people, no models, no clothing, no mannequins, no text. Any garment or person mentioned in the brief is context only and must NOT appear.`,
              image_size:
                body.aspect === "landscape"
                  ? { width: 1024, height: 768 }
                  : body.aspect === "square"
                    ? { width: 1024, height: 1024 }
                    : { width: 768, height: 1024 },
              num_images: 1,
              num_inference_steps: 4,
              output_format: "png",
              enable_safety_checker: true,
            }
          : reference
            ? {
                prompt,
                image_url: referenceUrl,
                num_images: 1,
                aspect_ratio:
                  body.aspect === "portrait"
                    ? "3:4"
                    : body.aspect === "landscape"
                      ? "4:3"
                      : "1:1",
                output_format: "png",
              }
            : {
                prompt,
                image_size:
                  body.aspect === "portrait"
                    ? { width: 768, height: 1024 }
                    : body.aspect === "landscape"
                      ? { width: 1024, height: 768 }
                      : { width: 1024, height: 1024 },
                num_images: 1,
                num_inference_steps: 4,
                output_format: "png",
                enable_safety_checker: true,
              };
        const result = await runFal(
          body.backgroundOnly ? "fal-ai/flux/schnell" : endpoint,
          input,
          job.id,
        );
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
        fs.writeFileSync(path.join(dataDir, "media", file), buffer);
        put("assets", {
          id,
          title: body.title || assetTitle(body.prompt),
          mode: body.mode,
          prompt: body.prompt,
          url: `/media/${file}`,
          createdAt: new Date().toISOString(),
          favorite: false,
          referenceId: reference?.id,
          provider: body.backgroundOnly ? "BRIA + FLUX Schnell" : endpoint,
          backgroundOnly: body.backgroundOnly,
          preservation,
        });
        assetIds.push(id);
      }
      put("jobs", { ...get("jobs", job.id), status: "completed", assetIds });
    } catch (e) {
      console.error("Generation failed:", e.status || e.name);
      put("jobs", {
        ...get("jobs", job.id),
        status: "failed",
        error:
          "Generation failed. Check your fal balance, model access, or prompt, then try again. Budget reservation retained for safety.",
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
    const model = "claude-haiku-4-5-20251001";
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
    reserveBudget(db, reserve, budget);
    const result = await anthropic.messages.create({
      model,
      max_tokens: maxTokens,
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
        text: `You are Loom, an expert fashion design partner. ${body.purpose === "enhance" ? "Rewrite the idea as a detailed image generation prompt. Return only the prompt, under 150 words." : "Give concise, practical fashion advice. Do not claim manufacturing accuracy or access to external trend data."}\n${body.prompt}`,
      },
    ],
    1000,
    0.03,
  );
  res.json({
    answer: body.purpose === "enhance" ? plainPrompt(answer) : answer,
  });
});
const packSchema = z.object({
  title: z.string(),
  summary: z.string(),
  sections: z.array(z.object({ title: z.string(), content: z.string() })),
});
app.post("/api/techpacks", async (req, res) => {
  const body = z
    .object({
      assetId: z.string(),
      title: z.string().min(1).max(100),
      pages: z
        .array(
          z.enum([
            "Overview",
            "Construction",
            "Colorways",
            "Fabric",
            "Size specification",
            "Bill of materials",
            "Graphic placement",
          ]),
        )
        .min(1)
        .max(7),
      fit: z.string().max(100),
      market: z.string().max(100),
      sampleSize: z.string().max(20),
      notes: z.string().max(2000),
    })
    .parse(req.body);
  const asset = source(body.assetId);
  const profile = get("settings", "profile");
  const content = [
    imageBlock(asset),
    {
      type: "text",
      text: `Create a draft fashion tech pack from this image and brief: ${asset.prompt}. Brand: ${profile?.brand || "Loom"}. Brand notes: ${profile?.notes || ""}. Title: ${body.title}. Fit: ${body.fit}. Market: ${body.market}. Sample size: ${body.sampleSize}. Factory notes: ${body.notes}. Include ONLY these ordered sections: ${body.pages.join(", ")}. Output valid JSON only, no markdown, schema {"title":string,"summary":string,"sections":[{"title":string,"content":string}]}. Each content should contain useful concise specification lines. Explicitly mark ALL inferred construction, composition, sizes and measurements as PROPOSED / VERIFY WITH SAMPLE. Never invent verified physical measurements. The image alone cannot establish production specs. Maximum 1700 words.`,
    },
  ];
  const answer = await askClaude(content, 3500, 0.1);
  let parsed;
  try {
    parsed = packSchema.parse(
      JSON.parse(answer.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "")),
    );
  } catch {
    throw Object.assign(
      new Error(
        "Claude returned an invalid draft. No pack was saved; reservation retained.",
      ),
      { status: 502 },
    );
  }
  res.json(
    put("packs", {
      id: randomUUID(),
      ...parsed,
      title: body.title,
      assetId: asset.id,
      createdAt: new Date().toISOString(),
      config: body,
    }),
  );
});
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
      err.status && err.status < 500
        ? err.message
        : "The request could not be completed. Check provider access and try again.",
  });
});
app.listen(Number(process.env.PORT || 3000), "0.0.0.0", () =>
  console.log(`Loom listening on port ${process.env.PORT || 3000}`),
);
