import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { z } from "zod";
import {
  installTechPacks,
  packInput,
  tableSchema,
  illustrationTarget,
  attachIllustration,
  parseModelJSON,
} from "./tech-packs.js";
import {
  PACK_PAGES,
  PACK_VISUALS,
  packDocument,
  csvTable,
  packTextReservation,
  addPackSource,
  removePackSource,
  inventoryForSources,
  recoverPackInventory,
} from "../techpack.js";
import { generationSchema } from "./domain.js";
import { imageRequest } from "./image-models.js";
import { imageReservation } from "../models.js";

const garment = {
  id: "g1",
  assetId: "a",
  name: "Utility jacket",
  category: "Jacket",
  construction: "Visible patch pockets",
  fabric: "Appearance only; composition TBD",
  notes: "Verify hidden finishes",
};
const brief = {
  assetIds: ["a", "b"],
  title: "Jacket / trouser set",
  pages: [...PACK_PAGES],
  fit: "Relaxed",
  market: "Unisex",
  sampleSize: "M",
  notes: "Measurements in cm",
  garments: [garment, { ...garment, id: "g2", assetId: "b", name: "Trouser" }],
};
async function harness(t) {
  const tables = {
    packs: new Map(),
    assets: new Map([
      ["a", { id: "a", url: "/media/a.png", title: "Jacket" }],
      ["b", { id: "b", url: "/media/b.png", title: "Trouser" }],
    ]),
    jobs: new Map(),
    settings: new Map(),
  };
  const calls = [];
  let answer = "";
  const get = (table, id) => structuredClone(tables[table].get(id) || null);
  const put = (table, body) => {
    tables[table].set(body.id, JSON.parse(JSON.stringify(body)));
    return body;
  };
  const source = (id, archived = false) => {
    const a = get("assets", id);
    if (!a || (a.deleted && !archived))
      throw Object.assign(new Error("Source not found"), { status: 404 });
    return a;
  };
  const app = express();
  app.use(express.json());
  installTechPacks(app, {
    all: (table) => [...tables[table].values()],
    get,
    put,
    source,
    imageBlock: async (a) => ({ type: "image", source: { data: a.id } }),
    askClaude: async (content, maxTokens, reserve, schema) => {
      calls.push({ content, maxTokens, reserve, schema });
      if (answer instanceof Error) throw answer;
      return answer;
    },
  });
  app.use((err, req, res, next) =>
    res
      .status(err instanceof z.ZodError ? 400 : err.status || 500)
      .json({ error: err.message }),
  );
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const request = async (route, body, method = "POST") => {
    const res = await fetch(
      `http://127.0.0.1:${server.address().port}/api/techpacks${route}`,
      {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    return { status: res.status, body: await res.json() };
  };
  return {
    request,
    tables,
    calls,
    get,
    put,
    setAnswer: (a) => {
      answer = a;
    },
  };
}
const patchBody = (pack) => ({
  expectedVersion: pack.version,
  title: pack.title,
  summary: pack.summary,
  garments: pack.garments,
  sections: pack.sections,
});

test("removing and restoring primary views preserves reviewed inventory; extra views respect the eight-item limit", () => {
  const original = {
    ids: ["a", "b"],
    inventoryBeforeAnalysis: [
      { ...garment, notes: "Reviewed notes before analysis" },
    ],
    analysis: [{ ...garment, name: "Pending proposal" }],
    garments: [{ ...garment, notes: "Keep the hidden pocket specification" }],
  };
  const removed = removePackSource(original, "a");
  assert.deepEqual(
    removed.inventoryBeforeAnalysis,
    original.inventoryBeforeAnalysis,
  );
  assert.deepEqual(removed.analysis, original.analysis);
  assert.equal(removed.garments[0].notes, original.garments[0].notes);
  assert.equal(removed.garments[0].assetId, "");
  assert.equal(original.garments[0].assetId, "a");
  const restored = addPackSource(
    removed,
    { id: "a", title: "Jacket front" },
    "unused",
  );
  assert.equal(restored.garments.length, 1);
  assert.equal(restored.garments[0].assetId, "a");
  assert.equal(restored.garments[0].notes, original.garments[0].notes);
  const full = {
    ...original,
    garments: Array.from({ length: 8 }, (_, i) => ({
      ...garment,
      id: `g${i}`,
    })),
  };
  const extra = addPackSource(
    full,
    { id: "c", title: "Back view" },
    "not-used",
  );
  assert.equal(extra.garments.length, 8);
  assert.deepEqual(
    extra.inventoryBeforeAnalysis,
    original.inventoryBeforeAnalysis,
  );
  assert.deepEqual(extra.ids, ["a", "b", "c"]);
  assert.equal(
    packInput.parse({ ...brief, assetIds: extra.ids, garments: extra.garments })
      .garments.length,
    8,
  );
});

test("inventory recovery is a proposal, retains newer garment notes, and relinks restored views", () => {
  const before = [
    {
      ...garment,
      assetId: "",
      previousAssetId: "a",
      notes: "Original reviewed construction",
    },
  ];
  const draft = {
    ids: ["a", "b"],
    garments: [
      {
        ...garment,
        id: "new",
        assetId: "b",
        notes: "New garment with manual notes",
      },
    ],
    inventoryBeforeAnalysis: before,
    analysis: null,
  };
  const staged = recoverPackInventory(draft);
  assert.deepEqual(staged.garments, draft.garments);
  assert.equal(staged.analysis[0].assetId, "a");
  assert.equal(staged.analysis[0].notes, before[0].notes);
  assert.equal(recoverPackInventory(staged), staged);
  const detached = inventoryForSources(staged.analysis, ["b"]);
  assert.equal(detached[0].assetId, "");
  assert.equal(detached[0].previousAssetId, "a");
  assert.equal(inventoryForSources(detached, ["a", "b"])[0].assetId, "a");
});

test("pack inputs bound sources, duplicate pages, table dimensions and inventory ownership", () => {
  assert.deepEqual(packInput.parse(brief).assetIds, ["a", "b"]);
  assert.equal(packTextReservation(4), 0.4);
  assert.throws(() => packInput.parse({ ...brief, assetIds: undefined }));
  assert.throws(() =>
    packInput.parse({ ...brief, assetIds: ["a", "b", "c", "d", "e"] }),
  );
  assert.throws(() =>
    packInput.parse({ ...brief, pages: ["Overview", "Overview"] }),
  );
  assert.throws(() =>
    packInput.parse({
      ...brief,
      garments: [{ ...garment, assetId: "foreign" }],
    }),
  );
  assert.throws(() =>
    packInput.parse({ ...brief, garments: [garment, garment] }),
  );
  assert.throws(() =>
    tableSchema.parse({ columns: ["POM", "cm"], rows: [["length"]] }),
  );
  assert.throws(() =>
    tableSchema.parse({
      columns: ["POM"],
      rows: Array.from({ length: 31 }, () => ["x"]),
    }),
  );
});

test("free multi-garment packs persist tables, order, metadata and images without calling providers", async (t) => {
  const h = await harness(t),
    created = await h.request("/local", brief);
  assert.equal(created.status, 201);
  let p = created.body;
  assert.equal(p.provider, "manual");
  assert.equal(p.sources.length, 2);
  assert.equal(p.garments.length, 2);
  assert.deepEqual(
    p.sections.map((s) => s.title),
    brief.pages,
  );
  const spec = p.sections.find((s) => s.title === "Size specification");
  assert.equal(spec.table.rows[0][3], "TBD");
  const sections = [...p.sections].reverse().map((s) =>
    s.id === spec.id
      ? {
          ...s,
          content: "Waist measured flat",
          table: {
            columns: ["POM", "Target (cm)", "Status"],
            rows: [["Waist", "38", "SAMPLE VERIFIED"]],
          },
          images: [
            {
              assetId: "b",
              url: "https://invalid.example/tracker",
              caption: "Trouser front",
            },
          ],
          garmentId: "g2",
        }
      : s,
  );
  const saved = await h.request(
    `/${p.id}`,
    {
      ...patchBody(p),
      title: "Factory handoff",
      sections,
      config: {
        fit: "Regular",
        market: "Japan",
        sampleSize: "M",
        notes: "Confirm stitch allowance",
      },
    },
    "PATCH",
  );
  assert.equal(saved.status, 200);
  p = saved.body;
  assert.equal(p.version, 2);
  assert.equal(p.title, "Factory handoff");
  assert.equal(p.config.notes, "Confirm stitch allowance");
  assert.deepEqual(
    p.sections.map((s) => s.id),
    sections.map((s) => s.id),
  );
  assert.equal(
    p.sections.find((s) => s.id === spec.id).images[0].url,
    "/media/b.png",
  );
  assert.equal(
    h.get("packs", p.id).sections.find((s) => s.id === spec.id).table
      .rows[0][1],
    "38",
  );
  assert.equal(
    (
      await h.request(
        `/${p.id}`,
        { ...patchBody(p), expectedVersion: 1 },
        "PATCH",
      )
    ).status,
    409,
  );
  assert.equal(
    (
      await h.request(
        `/${p.id}`,
        {
          ...patchBody(p),
          sections: [
            { ...p.sections[0], images: [{ assetId: "foreign", caption: "" }] },
          ],
        },
        "PATCH",
      )
    ).status,
    404,
  );
  assert.equal(h.calls.length, 0);
});

test("retained archived illustrations survive edits but cannot become new attachments", async (t) => {
  const h = await harness(t);
  let p = (await h.request("/local", brief)).body;
  p = (
    await h.request(
      `/${p.id}`,
      {
        ...patchBody(p),
        sections: p.sections.map((s, i) =>
          i === 0
            ? { ...s, images: [{ assetId: "b", caption: "Kept reference" }] }
            : s,
        ),
      },
      "PATCH",
    )
  ).body;
  h.put("assets", { ...h.get("assets", "b"), deleted: true });
  const saved = await h.request(
    `/${p.id}`,
    { ...patchBody(p), summary: "Retained photograph" },
    "PATCH",
  );
  assert.equal(saved.status, 200);
  assert.equal(saved.body.sections[0].images[0].url, "/media/b.png");
  const other = (
    await h.request("/local", {
      ...brief,
      assetIds: ["a"],
      garments: [garment],
    })
  ).body;
  assert.equal(
    (
      await h.request(
        `/${other.id}`,
        {
          ...patchBody(other),
          sections: [
            {
              ...other.sections[0],
              images: [{ assetId: "b", caption: "Not retained" }],
            },
          ],
        },
        "PATCH",
      )
    ).status,
    404,
  );
});

test("pending illustration jobs protect their section and image slot; completion merges current edits", async (t) => {
  const h = await harness(t);
  let p = (await h.request("/local", brief)).body;
  const sid = p.sections[0].id;
  h.put("jobs", {
    id: "j",
    status: "running",
    techpack: { packId: p.id, sectionId: sid },
  });
  assert.equal(
    (
      await h.request(
        `/${p.id}`,
        { ...patchBody(p), sections: p.sections.slice(1) },
        "PATCH",
      )
    ).status,
    409,
  );
  const images = Array.from({ length: 4 }, () => ({
    assetId: "a",
    caption: "A",
  }));
  assert.equal(
    (
      await h.request(
        `/${p.id}`,
        { ...patchBody(p), sections: [{ ...p.sections[0], images }] },
        "PATCH",
      )
    ).status,
    409,
  );
  p = (
    await h.request(
      `/${p.id}`,
      { ...patchBody(p), title: "Edited while running" },
      "PATCH",
    )
  ).body;
  const attached = attachIllustration(p, sid, {
    id: "new-image",
    url: "/media/new.png",
  });
  assert.equal(attached.title, "Edited while running");
  assert.equal(attached.version, 3);
  assert.equal(attached.sections[0].images.length, 1);
  assert.match(attached.sections[0].images[0].caption, /AI interpretation/);
});

test("illustration requests select the existing edit pipeline and reject invalid targets before spending", () => {
  const p = {
    id: "p",
    assetId: "a",
    assetUrl: "/media/a.png",
    sections: [{ id: "s", title: "Sketch", content: "Pocket details" }],
  };
  const body = generationSchema.parse({
    mode: "cad",
    prompt: "Jacket flat with exact visible pockets",
    referenceId: "a",
    techpack: { packId: "p", sectionId: "s" },
  });
  const target = illustrationTarget(p, body),
    request = imageRequest(
      body,
      "data:image/png;base64,source",
      undefined,
      target.direction,
    );
  assert.equal(request.endpoint, "microsoft/mai-image-2.7/edit");
  assert.match(request.input.prompt, /front and back technical fashion flat/i);
  assert.equal(imageReservation(body), 0.15);
  assert.equal(imageReservation({ ...body, resolution: "2K" }), 0.6);
  for (const change of [
    { count: 2 },
    { referenceId: "foreign" },
    { mode: "fabric" },
    { onModel: true },
    { transparent: true },
    { techpack: { packId: "p", sectionId: "foreign" } },
  ])
    assert.throws(() => illustrationTarget(p, { ...body, ...change }));
  assert.throws(() =>
    illustrationTarget(
      {
        ...p,
        sections: [
          { ...p.sections[0], images: Array(4).fill({ assetId: "a" }) },
        ],
      },
      body,
    ),
  );
  for (const title of [
    "Overview",
    "Detail",
    "Fabric",
    "Colorways",
    "Construction",
    "Graphic placement",
  ])
    assert.ok(PACK_VISUALS[title]);
});

test("analysis returns editable inventory and charges by unique bounded source count", async (t) => {
  const h = await harness(t);
  h.setAnswer(JSON.stringify({ garments: [{ ...garment, id: undefined }] }));
  const result = await h.request("/analyze", { assetIds: ["a", "b"] });
  assert.equal(result.status, 200);
  assert.ok(result.body.garments[0].id);
  assert.equal(result.body.reviewRequired, true);
  assert.equal(h.calls[0].reserve, 0.2);
  assert.equal(h.calls[0].content.filter((c) => c.type === "image").length, 2);
  h.setAnswer(
    JSON.stringify({ garments: [{ ...garment, assetId: "foreign" }] }),
  );
  assert.equal((await h.request("/analyze", { assetIds: ["a"] })).status, 502);
  assert.equal(h.tables.packs.size, 0);
});

test("Claude draft validates exact sections, retains structured cells, and never retries an invalid response", async (t) => {
  const h = await harness(t),
    draft = {
      summary: "Draft set. Verify all sizes.",
      sections: [
        {
          title: "Bill of materials",
          content: "Proposed fabric",
          table: {
            columns: ["Component", "Composition"],
            rows: [["Shell", "TBD"]],
          },
        },
        { title: "Overview", content: "Two garments, proposed construction" },
      ],
    };
  h.setAnswer("```json\n" + JSON.stringify(draft) + "\n```");
  const input = { ...brief, pages: ["Overview", "Bill of materials"] };
  const result = await h.request("", input);
  assert.equal(result.status, 200);
  assert.deepEqual(
    result.body.sections.map((s) => s.title),
    input.pages,
  );
  assert.equal(result.body.sections[1].table.rows[0][1], "TBD");
  assert.equal(h.calls[0].reserve, 0.2);
  assert.match(h.calls[0].content.at(-1).text, /never invented as verified/);
  assert.deepEqual(
    h.calls[0].schema.shape.sections.element.shape.title.options,
    input.pages,
  );
  h.setAnswer(
    '{"summary":"Bad","sections":[{"title":"Overview","content":"one"}]}',
  );
  assert.equal((await h.request("", input)).status, 502);
  assert.equal(h.tables.packs.size, 1);
  assert.equal(h.calls.length, 2);
  h.setAnswer(
    JSON.stringify({
      ...draft,
      sections: [...draft.sections, draft.sections[0]],
    }),
  );
  assert.equal((await h.request("", input)).status, 502);
  assert.equal(h.tables.packs.size, 1);
  assert.throws(
    () => parseModelJSON("truncated", z.object({ title: z.string() })),
    /No automatic retry/,
  );
});

test("pack-aware advice reads the saved selected section and never applies itself", async (t) => {
  const h = await harness(t),
    p = (await h.request("/local", brief)).body;
  h.setAnswer(
    JSON.stringify({
      answer: "Confirm pocket bag reinforcement.",
      suggestedContent:
        "PROPOSED: bar-tack pocket corners; verify with sample.",
    }),
  );
  const result = await h.request(`/${p.id}/assistant`, {
    sectionId: p.sections[2].id,
    prompt: "What should I ask the factory?",
  });
  assert.equal(result.status, 200);
  assert.match(result.body.suggestedContent, /PROPOSED/);
  assert.match(h.calls[0].content[0].text, /Utility jacket/);
  assert.match(h.calls[0].content[0].text, /Construction/);
  assert.equal(h.calls[0].reserve, 0.03);
  assert.deepEqual(h.get("packs", p.id), p);
  assert.equal(
    (
      await h.request(`/${p.id}/assistant`, {
        sectionId: "foreign",
        prompt: "Factory advice",
      })
    ).status,
    400,
  );
  assert.equal(h.calls.length, 1);
});

test("legacy packs upgrade in memory without losing content, and CSV quotes cells and neutralizes formulas", () => {
  const legacy = {
    id: "old",
    assetId: "a",
    assetUrl: "/media/a.png",
    title: "Old draft",
    sections: [{ title: "Overview", content: "Existing notes" }],
  };
  const p = packDocument(legacy);
  assert.equal(p.version, 0);
  assert.equal(p.sections[0].content, "Existing notes");
  assert.equal(p.sources[0].url, "/media/a.png");
  assert.equal(p.sections[0].images.length, 0);
  assert.equal(legacy.version, undefined);
  const csv = csvTable({
    columns: ["Name", "Value"],
    rows: [
      ['a,"b"', "=1+1"],
      ["two\nlines", "@SUM(A1)"],
    ],
  });
  assert.match(csv, /"a,""b"""/);
  assert.match(csv, /"'=1\+1"/);
  assert.match(csv, /"'@SUM/);
  assert.match(csv, /two\nlines/);
});
