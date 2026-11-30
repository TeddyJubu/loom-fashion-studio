import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import sharp from "sharp";
import { unzipSync, strFromU8 } from "fflate";
import { createStore } from "./store.js";
import { createClaudeRequester } from "./claude.js";
import { createProviderBudgets } from "./budgets.js";
import { workspaceMediaUrls } from "./media.js";
import { installWorkspace } from "./workspace.js";
import {
  installVectorSketches,
  renderVectorSketch,
  vectorDocumentSchema,
  vectorPrompt,
  generatedDocumentSchema,
  applySourceGuides,
} from "./vector-sketches.js";

function garment() {
  return {
    title: "Utility jacket",
    fabricColor: "#61818b",
    views: ["front", "back"].map((name) => ({
      name,
      paths: [
        {
          label: "Body panel",
          role: "panel",
          d: "M100 50L300 50L290 440L110 440Z",
          fill: "fabric",
        },
        {
          label: "Point collar",
          role: "panel",
          d: "M150 50L200 75L250 50L230 30L170 30Z",
          fill: "fabric",
        },
        { label: "Yoke", role: "seam", d: "M105 100L295 100", fill: "none" },
        {
          label: "Topstitch",
          role: "stitch",
          d: "M115 425L285 425",
          fill: "none",
        },
        {
          label: "Pocket",
          role: "detail",
          d: "M130 250L170 250L170 290L130 290Z",
          fill: "none",
        },
      ],
      callouts: [
        { label: "Point collar", x: 175, y: 50 },
        { label: "Hem stitching", x: 280, y: 425 },
      ],
    })),
    notes: ["Confirm hidden construction with the maker."],
  };
}

test("plain source-guided garments need no invented internal details or callouts", () => {
  const response = garment();
  for (const view of response.views) {
    view.paths = [];
    view.callouts = [];
    view.sourceGuide = "left";
  }
  assert.equal(generatedDocumentSchema.safeParse(response).success, true);
  for (const view of response.views) {
    delete view.sourceGuide;
    view.paths.push({
      label: "Source contour",
      role: "panel",
      d: "M50 50L350 50L350 300L50 300Z",
      fill: "fabric",
    });
  }
  assert.equal(vectorDocumentSchema.safeParse(response).success, true);
  assert.match(renderVectorSketch(response, "technical"), /Source contour/);
});

test("combined-photo guide positions are independent of front/back view names", () => {
  const response = garment();
  response.views[0].sourceGuide = "right";
  response.views[1].sourceGuide = "left";
  const front = "M50 50L350 50L350 300L50 300Z";
  const back = "M75 50L325 50L325 280L75 280Z";
  const guides = [
    { name: "left", d: back },
    { name: "right", d: front },
  ];
  const { doc, sourceContourViews } = applySourceGuides(response, guides);
  assert.equal(doc.views[0].paths[0].d, front);
  assert.equal(doc.views[1].paths[0].d, back);
  assert.deepEqual(sourceContourViews, ["front", "back"]);
  assert.equal(
    doc.views[0].paths[1].fill,
    "fabric",
    "An overlapping folded component keeps its occluding fill",
  );
  response.views[1].sourceGuide = "right";
  assert.throws(() => applySourceGuides(response, guides), /view mapping/);
});

test("a separate back photo unambiguously identifies the first photo as front", () => {
  const prompt = vectorPrompt({
    backAssetId: "back",
    sourceViews: "front-back",
    notes: "",
  });
  assert.match(prompt, /primary photo shows FRONT\./);
  assert.match(prompt, /second photo provides the BACK/);
  assert.doesNotMatch(prompt, /primary photo shows FRONT AND BACK/);
});

test("vector exports contain editable geometry, escaped labels and explicitly inferred views", async () => {
  const doc = garment();
  doc.title = '<script>alert("no")</script>';
  doc.views[0].callouts[0].label = '<image href="https://invalid.test"/>';
  const colored = renderVectorSketch(doc, "colored", ["front"]);
  const technical = renderVectorSketch(doc, "technical", ["front", "back"]);
  assert.match(colored, /fill="#61818b"/);
  assert.doesNotMatch(technical, /fill="#61818b"/);
  assert.match(colored, /BACK — INFERRED, CONFIRM/);
  assert.doesNotMatch(technical, /INFERRED, CONFIRM/);
  assert.match(technical, /&lt;image/);
  assert.match(technical, /href=&quot;/);
  assert.match(colored, /&lt;script&gt;/);
  assert.doesNotMatch(
    colored + technical,
    /<(image|script|foreignObject)\b|data:image|onload=/,
  );
  assert.match(technical, /id="front-panel-1"/);
  assert.match(technical, /id="back-callout-right-1"/);
  assert.match(technical, /stroke-dasharray=/);
  const png = await sharp(Buffer.from(technical)).png().toBuffer();
  assert.equal((await sharp(png).metadata()).width, 1600);
});

test("model geometry rejects executable payloads, oversized coordinates and missing views", () => {
  const compact = garment();
  compact.views[0].paths[2].d = "M0 0 A5 5 0 0110 10";
  assert.equal(vectorDocumentSchema.safeParse(compact).success, true);
  compact.views[0].paths[2].d = "M0 0 A+5+5 0 01 1e+2 10";
  assert.equal(vectorDocumentSchema.safeParse(compact).success, true);
  assert.match(renderVectorSketch(compact, "colored"), /A 5 5 0 01 1e\+2 10/);
  for (const change of [
    (d) => {
      d.views[0].paths[0].d = "M0 0LZ";
    },
    (d) => {
      d.views[0].paths[0].d = "M0 0C1 2 3Z";
    },
    (d) => {
      d.views[0].paths[0].d = "M0 0A5 5 0 3 0 20 20Z";
    },
    (d) => {
      d.views[0].paths[0].d = 'M0 0"/><script>alert(1)</script>';
    },
    (d) => {
      d.views[0].paths[0].d = "M1e999 0L10 10Z";
    },
    (d) => {
      d.fabricColor = 'url("https://invalid.test")';
    },
    (d) => {
      d.views[1].name = "front";
    },
    (d) => {
      d.views[0].callouts[0].x = -100;
    },
    (d) => {
      d.views[0].paths.forEach((p) => {
        p.role = "detail";
      });
    },
  ]) {
    const doc = garment();
    change(doc);
    assert.equal(vectorDocumentSchema.safeParse(doc).success, false);
  }
});

test("conversion saves a private vector pair, exports SVGs and reserves exactly once before submission", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-vector-test-"));
  fs.mkdirSync(path.join(dir, "media"));
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL,owner_id TEXT NOT NULL DEFAULT 'guest'); INSERT INTO usage(amount,created_at) VALUES(5.58,'prior')",
  );
  const store = createStore(db);
  const budgets = createProviderBudgets(db, {});
  const total = () =>
    db.prepare("SELECT SUM(amount) AS amount FROM usage").get().amount;
  const png = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  for (const id of ["photo-front", "photo-back"]) {
    fs.writeFileSync(path.join(dir, "media", `${id}.png`), png);
    store.withOwner("a", () =>
      store.put("assets", {
        id,
        title: id,
        url: `/media/${id}.png`,
        mode: "upload",
      }),
    );
  }
  let calls = 0,
    counted = 0,
    response = garment(),
    failProvider = false;
  const requests = [];
  const askClaude = createClaudeRequester({
    model: "test-only-model",
    reserve: (amount) => budgets.reserve("anthropic", amount, store.owner()),
    client: {
      messages: {
        countTokens: async () => {
          counted++;
          return { input_tokens: 1000 };
        },
        create: async (body) => {
          calls++;
          requests.push(body);
          assert.equal(
            db
              .prepare("SELECT amount FROM usage ORDER BY id DESC LIMIT 1")
              .get().amount,
            0.2,
          );
          if (failProvider) throw new Error("Provider failed after submission");
          return {
            stop_reason: "end_turn",
            content: [{ type: "text", text: JSON.stringify(response) }],
          };
        },
      },
    },
  });
  const app = express();
  app.use(express.json());
  // Trusted owner injection is only a test harness; production uses account middleware.
  app.use((req, res, next) =>
    store.withOwner(req.get("X-Test-Owner") || "b", next),
  );
  app.use(
    "/media",
    (req, res, next) =>
      workspaceMediaUrls(store.all("assets"), []).has(`/media${req.path}`)
        ? next()
        : res.sendStatus(404),
    express.static(path.join(dir, "media")),
  );
  installVectorSketches(app, {
    store,
    askClaude,
    dataDir: dir,
    source: (id) => {
      const a = store.get("assets", id);
      if (!a || a.deleted)
        throw Object.assign(new Error("Reference not found"), { status: 400 });
      return a;
    },
    imageBlock: async () => ({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/png",
        data: png.toString("base64"),
      },
    }),
  });
  installWorkspace(app, { db, ledger: db, store, dataDir: dir });
  app.use((err, req, res, next) =>
    res.status(err.status || 500).json({ error: err.message }),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const request = (url, body, owner = "a") =>
    fetch(`http://127.0.0.1:${server.address().port}${url}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Test-Owner": owner },
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal(
    (await request("/api/vector-sketches", { assetId: "photo-front" }, "b"))
      .status,
    400,
  );
  assert.equal(
    (
      await request("/api/vector-sketches", {
        assetId: "photo-front",
        backAssetId: "photo-front",
      })
    ).status,
    400,
  );
  assert.equal(total(), 5.58);
  assert.equal(calls, 0);
  const converted = await request("/api/vector-sketches", {
    assetId: "photo-front",
    backAssetId: "photo-back",
    sourceViews: "front",
    notes: "Keep original collar",
  });
  assert.equal(converted.status, 200);
  const result = await converted.json();
  assert.equal(result.assets.length, 2);
  assert.equal(calls, 1);
  assert.equal(requests[0].thinking.type, "adaptive");
  assert.equal(requests[0].output_config.effort, "high");
  assert.equal(requests[0].max_tokens, 20000);
  assert.equal(counted, 1);
  assert.equal(
    requests[0].messages[0].content.filter((c) => c.type === "image").length,
    2,
  );
  assert.match(requests[0].messages[0].content[0].text, /Keep original collar/);
  assert.deepEqual(result.assets[0].vectorSketch.observedViews, [
    "front",
    "back",
  ]);
  assert.equal(result.assets[0].ownerId, "a");
  assert.equal(
    store.withOwner("a", () => store.get("jobs", result.jobId).status),
    "completed",
  );
  assert.ok(Math.abs(total() - 5.78) < 1e-9);
  for (const a of result.assets) {
    assert.equal((await request(a.vectorUrl)).status, 200);
    assert.equal((await request(a.vectorUrl, undefined, "b")).status, 404);
    assert.equal((await request(a.url, undefined, "b")).status, 404);
  }
  const ids = result.assets.map((a) => a.id).join(",");
  const zip = await request(`/api/assets/download?ids=${ids}`);
  assert.equal(zip.status, 200);
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  for (const a of result.assets)
    assert.match(strFromU8(files[`${a.id}.svg`]), /<path /);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  assert.deepEqual(manifest[0].sourceIds, ["photo-front", "photo-back"]);
  assert.equal(
    (await request(`/api/assets/download?ids=${ids}`, undefined, "b")).status,
    404,
  );
  assert.ok(Math.abs(total() - 5.78) < 1e-9, "Downloading is free");
  const beforeFiles = fs.readdirSync(path.join(dir, "media"));
  response = { ...garment(), fabricColor: "invalid" };
  assert.equal(
    (await request("/api/vector-sketches", { assetId: "photo-front" })).status,
    502,
  );
  assert.deepEqual(fs.readdirSync(path.join(dir, "media")), beforeFiles);
  assert.equal(calls, 2, "Invalid model geometry is not retried");
  failProvider = true;
  assert.equal(
    (await request("/api/vector-sketches", { assetId: "photo-front" })).status,
    500,
  );
  assert.equal(calls, 3);
  assert.ok(
    Math.abs(total() - 6.18) < 1e-9,
    "Failed submissions retain their reservation",
  );
  budgets.reserve("anthropic", 9.39);
  assert.equal(
    (await request("/api/vector-sketches", { assetId: "photo-front" })).status,
    402,
  );
  assert.equal(calls, 3, "Budget exhausted before provider submission");
  assert.deepEqual(fs.readdirSync(path.join(dir, "media")), beforeFiles);
});
