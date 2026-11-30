import { randomBytes, randomUUID, createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { zipSync, strToU8 } from "fflate";
import { z } from "zod";
import { LIBRARY, librarySvg } from "../library.js";
import { packDocument } from "../techpack.js";

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const hash = (value) => createHash("sha256").update(value).digest("hex");
const now = () => new Date().toISOString();
const modelPhotoDir = fileURLToPath(
  new URL("../assets/model-references/", import.meta.url),
);
const resourceInput = (item) =>
  item.file
    ? path.join(modelPhotoDir, item.file)
    : Buffer.from(librarySvg(item));
const ids = z
  .array(z.string().min(1).max(100))
  .min(1)
  .max(100)
  .refine((v) => new Set(v).size === v.length, "Select distinct items.");
const license =
  "Original Bloom sample artwork. Dedicated to the public domain under CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/). Shape sources require manual setup; these are not native Procreate brushsets. Illustrations are not production CAD.\n";

export function installWorkspace(app, { db, ledger, store, dataDir }) {
  const { all, get, put, del, owner, raw, withOwner, transaction } = store;
  const asset = (id) => {
    const a = get("assets", id);
    if (!a || a.deleted) fail(404, "Image not found in this workspace.");
    return a;
  };
  const resource = (id) => {
    const item = LIBRARY.find((v) => v.id === id);
    if (!item) fail(404, "Library resource not found.");
    return item;
  };
  app.delete("/api/history", (req, res) => {
    const finished = all("jobs").filter((j) =>
      ["completed", "failed"].includes(j.status),
    );
    transaction(() => finished.forEach((j) => del("jobs", j.id)));
    res.json({ cleared: finished.length });
  });
  app.get("/api/library", (req, res) =>
    res.json({
      items: LIBRARY,
      owned: all("orders").map((o) => o.resourceId),
      favorites: get("settings", "library-favorites")?.ids || [],
    }),
  );
  app.post("/api/library/favorites", (req, res) => {
    const body = z
      .object({ id: z.string(), favorite: z.boolean() })
      .parse(req.body);
    resource(body.id);
    const saved = new Set(get("settings", "library-favorites")?.ids || []);
    if (body.favorite) saved.add(body.id);
    else saved.delete(body.id);
    res.json(put("settings", { id: "library-favorites", ids: [...saved] }));
  });
  app.get("/api/library/:id/image", (req, res) => {
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    const item = resource(req.params.id);
    if (item.file)
      return res
        .type("image/jpeg")
        .sendFile(path.join(modelPhotoDir, item.file));
    res.type("image/svg+xml").send(librarySvg(item));
  });
  app.get("/api/library/:id/download", async (req, res) => {
    const item = resource(req.params.id);
    if (item.file)
      return res
        .attachment(item.file)
        .type("image/jpeg")
        .sendFile(path.join(modelPhotoDir, item.file));
    if (item.category === "brushes") {
      const files = { "LICENSE.txt": strToU8(license) };
      for (let i = 0; i < 3; i++)
        files[`shape-${i + 1}.png`] = await sharp(
          Buffer.from(librarySvg(item, i)),
        )
          .resize(1024, 1024, { fit: "contain", background: "black" })
          .png()
          .toBuffer();
      return res
        .attachment(`${item.id}.zip`)
        .type("application/zip")
        .send(Buffer.from(zipSync(files)));
    }
    if (req.query.format === "svg")
      return res
        .attachment(`${item.id}.svg`)
        .type("image/svg+xml")
        .send(librarySvg(item));
    res
      .attachment(`${item.id}.png`)
      .type("image/png")
      .send(
        await sharp(Buffer.from(librarySvg(item)))
          .png()
          .toBuffer(),
      );
  });
  app.post("/api/library/:id/acquire", (req, res) => {
    const item = resource(req.params.id);
    res.json(
      all("orders").find((o) => o.resourceId === item.id) ||
        put("orders", {
          id: randomUUID(),
          resourceId: item.id,
          title: item.title,
          amount: 0,
          currency: "USD",
          license: item.license,
          type: "free-resource",
          createdAt: now(),
        }),
    );
  });
  app.post("/api/library/:id/use", async (req, res) => {
    const item = resource(req.params.id),
      id = randomUUID();
    await sharp(resourceInput(item))
      .png()
      .toFile(path.join(dataDir, "media", `${id}.png`));
    res.status(201).json(
      put("assets", {
        id,
        title: item.title,
        mode: item.mode,
        kind:
          item.category === "avatar"
            ? "avatar"
            : item.category === "fabric"
              ? "fabric"
              : ["graphic", "brushes"].includes(item.category)
                ? "graphic"
                : "garment",
        url: `/media/${id}.png`,
        libraryId: item.id,
        license: item.license,
        ...(item.sourceUrl
          ? {
              sourceUrl: item.sourceUrl,
              photographer: item.photographer,
              photographerUrl: item.photographerUrl,
              licenseUrl: item.licenseUrl,
            }
          : {}),
        prompt: item.prompt,
        createdAt: now(),
      }),
    );
  });
  app.post("/api/assets/bulk", (req, res) => {
    const body = z
      .object({
        ids,
        action: z.enum(["archive", "favorite", "unfavorite", "move"]),
        collectionId: z.string().nullable().optional(),
      })
      .parse(req.body);
    const images = body.ids.map(asset);
    if (
      body.action === "move" &&
      body.collectionId &&
      !get("collections", body.collectionId)
    )
      fail(404, "Collection not found.");
    transaction(() =>
      images.forEach((a) =>
        put("assets", {
          ...a,
          ...(body.action === "archive"
            ? { deleted: true }
            : body.action === "move"
              ? { collectionId: body.collectionId || null }
              : { favorite: body.action === "favorite" }),
        }),
      ),
    );
    res.json({ count: images.length });
  });
  app.get("/api/assets/download", (req, res) => {
    const selected = z
      .array(z.string().min(1).max(100))
      .min(1)
      .max(20)
      .parse(String(req.query.ids || "").split(","))
      .map(asset);
    const files = {},
      manifest = [];
    let bytes = 0;
    for (const a of selected) {
      const file = path.join(dataDir, "media", path.basename(a.url));
      bytes += fs.statSync(file).size;
      if (bytes > 64 * 1024 * 1024)
        fail(413, "Select fewer images; ZIP downloads are limited to 64 MB.");
      const name = `${a.id}${path.extname(file)}`;
      files[name] = fs.readFileSync(file);
      let vectorFile;
      if (a.vectorUrl) {
        vectorFile = `${a.id}.svg`;
        const svg = fs.readFileSync(
          path.join(dataDir, "media", path.basename(a.vectorUrl)),
        );
        bytes += svg.length;
        if (bytes > 64 * 1024 * 1024)
          fail(413, "Select fewer images; ZIP downloads are limited to 64 MB.");
        files[vectorFile] = svg;
      }
      manifest.push({
        file: name,
        ...(vectorFile
          ? {
              vectorFile,
              sourceIds: a.vectorSketch.sourceIds,
              variant: a.vectorSketch.variant,
            }
          : {}),
        title: a.title,
        license:
          a.license ||
          "Check your source and provider terms before commercial use.",
        ...(a.sourceUrl
          ? {
              sourceUrl: a.sourceUrl,
              photographer: a.photographer,
              photographerUrl: a.photographerUrl,
              licenseUrl: a.licenseUrl,
            }
          : {}),
      });
    }
    files["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
    res
      .attachment("bloom-images.zip")
      .type("application/zip")
      .send(Buffer.from(zipSync(files, { level: 0 })));
  });
  app.patch("/api/collections/:id", (req, res) => {
    const c = get("collections", req.params.id);
    if (!c) fail(404, "Collection not found.");
    const body = z
      .object({ name: z.string().trim().min(1).max(80) })
      .parse(req.body);
    res.json(put("collections", { ...c, ...body }));
  });
  app.delete("/api/collections/:id", (req, res) => {
    if (!get("collections", req.params.id)) fail(404, "Collection not found.");
    transaction(() => {
      for (const a of all("assets").filter(
        (a) => a.collectionId === req.params.id,
      ))
        put("assets", { ...a, collectionId: null });
      del("collections", req.params.id);
    });
    res.json({ ok: true });
  });
  app.post("/api/collections/reorder", (req, res) => {
    const body = z.object({ ids }).parse(req.body),
      collections = all("collections");
    if (
      body.ids.length !== collections.length ||
      body.ids.some((id) => !get("collections", id))
    )
      fail(409, "Collections changed. Refresh before reordering.");
    transaction(() =>
      body.ids.forEach((id, position) =>
        put("collections", { ...get("collections", id), position }),
      ),
    );
    res.json({ ok: true });
  });
  app.get("/api/billing", (req, res) =>
    res.json({
      preference: get("settings", "plan") || {
        plan: "explore",
        period: "monthly",
      },
      orders: all("orders"),
      usage: ledger
        .prepare(
          "SELECT amount,provider,created_at AS createdAt FROM usage WHERE owner_id=? ORDER BY id DESC LIMIT 100",
        )
        .all(owner()),
      paymentsConnected: false,
      invoices: [],
    }),
  );
  app.post("/api/plans/preference", (req, res) => {
    const body = z
      .object({
        plan: z.enum(["explore", "maker", "studio"]),
        period: z.enum(["monthly", "yearly"]),
      })
      .parse(req.body);
    res.json(put("settings", { id: "plan", ...body }));
  });
  app.post("/api/feedback", (req, res) => {
    const body = z
      .object({
        type: z.enum(["feedback", "contact", "topup"]),
        subject: z.string().trim().min(3).max(120),
        message: z.string().trim().min(5).max(3000),
      })
      .parse(req.body);
    res.status(201).json(
      put("feedback", {
        ...body,
        id: randomUUID(),
        createdAt: now(),
        status: "saved-locally",
      }),
    );
  });
  const safeAsset = (a) => ({
    id: a.id,
    title: a.title,
    url: a.url,
    mode: a.mode,
  });
  app.post("/api/shares", (req, res) => {
    const body = z
      .object({
        type: z.enum(["asset", "collection", "pack"]),
        id: z.string().min(1).max(100),
      })
      .parse(req.body);
    let snapshot, images;
    if (body.type === "asset") {
      const a = asset(body.id);
      images = [a];
      snapshot = { title: a.title, images: [safeAsset(a)] };
    } else if (body.type === "collection") {
      const c = get("collections", body.id);
      if (!c) fail(404, "Collection not found.");
      images = all("assets").filter(
        (a) => !a.deleted && a.collectionId === c.id,
      );
      if (images.length > 100)
        fail(400, "Share collections of up to 100 images.");
      snapshot = { title: c.name, images: images.map(safeAsset) };
    } else {
      const original = get("packs", body.id);
      if (!original) fail(404, "Tech pack not found.");
      const pack = packDocument(original);
      const urls = new Set(
        [
          pack.assetUrl,
          ...pack.sources.map((s) => s.url),
          ...pack.sections.flatMap((s) => s.images.map((i) => i.url)),
        ].filter(Boolean),
      );
      images = all("assets").filter((a) => urls.has(a.url));
      // Deliberately exclude factory notes, account profile and provider prompts.
      snapshot = {
        title: pack.title,
        summary: pack.summary,
        images: images.map(safeAsset),
        sections: pack.sections.map((s) => ({
          title: s.title,
          content: s.content,
          table: s.table,
          images: s.images.map((i) => ({ url: i.url, caption: i.caption })),
        })),
      };
    }
    const token = randomBytes(32).toString("base64url"),
      id = hash(token);
    put("shares", {
      id,
      type: body.type,
      title: snapshot.title,
      snapshot,
      assetIds: images.map((a) => a.id),
      createdAt: now(),
      expiresAt: Date.now() + 7 * 86400000,
      revoked: false,
    });
    res.status(201).json({ id, token, path: `/#share=${token}` });
  });
  app.post("/api/shares/:id/revoke", (req, res) => {
    const share = get("shares", req.params.id);
    if (!share) fail(404, "Share link not found.");
    put("shares", { ...share, revoked: true });
    res.json({ ok: true });
  });
  const findShare = (token) => {
    if (!/^[\w-]{43}$/.test(token)) fail(404, "Share link not found.");
    const share = raw("shares").find((s) => s.id === hash(token));
    if (!share || share.revoked || share.expiresAt < Date.now())
      fail(404, "This link expired or was revoked.");
    return share;
  };
  app.get("/api/shares/:token", (req, res) => {
    const share = findShare(req.params.token);
    const imageUrl = (url) => {
      const a = share.snapshot.images.find((a) => a.url === url);
      return a ? `/api/shares/${req.params.token}/media/${a.id}` : "";
    };
    const snapshot = structuredClone(share.snapshot);
    for (const a of snapshot.images) a.url = imageUrl(a.url);
    for (const s of snapshot.sections || [])
      for (const a of s.images) a.url = imageUrl(a.url);
    res.setHeader("Referrer-Policy", "no-referrer");
    res.json({ ...snapshot, expiresAt: share.expiresAt, type: share.type });
  });
  app.get("/api/shares/:token/media/:id", (req, res) => {
    const share = findShare(req.params.token);
    if (!share.assetIds.includes(req.params.id))
      fail(404, "Image is not in this share.");
    const a = withOwner(share.ownerId || "guest", () =>
      get("assets", req.params.id),
    );
    if (!a) fail(404, "Image not found.");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.sendFile(path.join(dataDir, "media", path.basename(a.url)));
  });
}
