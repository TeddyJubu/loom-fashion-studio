import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import parseSVG from "svg-path-parser";
import { prepareVectorReferences } from "./vector-reference.js";

const block = (data) => ({
  type: "image",
  source: {
    type: "base64",
    media_type: "image/png",
    data: data.toString("base64"),
  },
});
const silhouette =
  "M70 110 L145 90 L155 75 L245 75 L255 90 L330 110 L370 280 L330 300 L285 210 L285 265 L115 265 L115 210 L70 300 L30 280 Z";
test("source contours preserve wide cropped silhouettes and their front/back coordinate frames", async () => {
  const image = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="white"/><path d="${silhouette}" fill="#9aafbf"/><g transform="translate(400 0)"><path d="${silhouette}" fill="#9aafbf"/></g></svg>`,
    ),
  )
    .png()
    .toBuffer();
  const guides = await prepareVectorReferences([block(image)], {
    sourceViews: "front-back",
  });
  assert.deepEqual(
    guides.map((g) => g.name),
    ["left", "right"],
  );
  for (const guide of guides) {
    const points = parseSVG(guide.d).filter((p) => p.x != null);
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const ratio =
      (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
    assert.ok(
      ratio > 1.4 && ratio < 1.6,
      "A boxy source cannot become a tall narrow template",
    );
    assert.match(guide.d, / Z$/);
    assert.ok(guide.d.length < 8000);
    const metadata = await sharp(
      Buffer.from(guide.image.source.data, "base64"),
    ).metadata();
    assert.equal(metadata.width, 400);
    assert.equal(metadata.height, 500);
    assert.deepEqual(guide.detailRegion, {
      left: 100,
      top: 20,
      width: 200,
      height: 280,
    });
    const detail = await sharp(
      Buffer.from(guide.detailImage.source.data, "base64"),
    ).metadata();
    assert.equal(detail.width, 800);
    assert.equal(detail.height, 1120);
    const lower = await sharp(
      Buffer.from(guide.lowerImage.source.data, "base64"),
    ).metadata();
    assert.equal(lower.width, 1200);
    assert.equal(lower.height, 720);
    assert.deepEqual(guide.lowerRegion, {
      left: 0,
      top: 260,
      width: 400,
      height: 240,
    });
    const sample = await sharp(
      Buffer.from(guide.detailImage.source.data, "base64"),
    )
      .extract({ left: 200, top: 920, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    assert.ok(
      sample[0] > 145 && sample[1] > 165,
      "Detail zoom retains the source fabric color at a grid intersection, not the guide's blue overlay",
    );
  }
  const separate = await prepareVectorReferences([block(image), block(image)], {
    backAssetId: "back",
    sourceViews: "front",
  });
  assert.deepEqual(
    separate,
    [],
    "Two garments in a purported single-view image are not silently traced as one",
  );
});

test("dark backgrounds and ambiguous combined arrangements do not pretend to be source-traced", async () => {
  const image = await sharp({
    create: { width: 400, height: 500, channels: 3, background: "black" },
  })
    .png()
    .toBuffer();
  assert.deepEqual(
    await prepareVectorReferences([block(image)], { sourceViews: "front" }),
    [],
  );
  const white = await sharp(image).negate().png().toBuffer();
  assert.deepEqual(
    await prepareVectorReferences([block(white)], {
      sourceViews: "front-back",
    }),
    [],
  );
});

test("midpoint-crossing sleeves cannot be accepted as complete contours", async () => {
  const image = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="white"/><path d="M80 100H320L420 260L380 300L310 220V300H100V220L60 280L20 250Z" fill="#8fa3b5"/></svg>`,
    ),
  )
    .png()
    .toBuffer();
  assert.deepEqual(
    await prepareVectorReferences([block(image)], {
      sourceViews: "front-back",
    }),
    [],
  );
});
