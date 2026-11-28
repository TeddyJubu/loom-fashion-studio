import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { compositeProtectedSubject } from "./composite.js";

test("protected garment pixels come from the original, never the remover or generator", async () => {
  const width = 16,
    height = 12;
  const rgb = Buffer.alloc(width * height * 3);
  const rgba = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    rgb.set([p % 256, (p * 2) % 256, (p * 3) % 256], p * 3);
    // Deliberately incorrect remover RGB, with an opaque subject and soft edge.
    rgba.set(
      [255, 0, 255, p >= 60 && p <= 120 ? 255 : p === 59 ? 128 : 0],
      p * 4,
    );
  }
  const original = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
  const cutout = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  const background = await sharp({
    create: {
      width: 10,
      height: 10,
      channels: 3,
      background: { r: 10, g: 30, b: 60 },
    },
  })
    .png()
    .toBuffer();
  const result = await compositeProtectedSubject(original, cutout, background);
  assert.equal(result.width, width);
  assert.equal(result.height, height);
  assert.equal(result.protectedPixels, 61);
  const output = await sharp(result.image).raw().toBuffer();
  for (let p = 0; p < width * height; p++) {
    if (p >= 60 && p <= 120)
      assert.deepEqual(
        output.subarray(p * 3, p * 3 + 3),
        rgb.subarray(p * 3, p * 3 + 3),
      );
    else if (p !== 59)
      assert.deepEqual([...output.subarray(p * 3, p * 3 + 3)], [10, 30, 60]);
  }
  assert.equal(
    output[59 * 3],
    Math.round((rgb[59 * 3] * 128 + 10 * 127) / 255),
  );
});

test("invalid segmentation cannot silently become a creative edit", async () => {
  const original = await sharp({
    create: { width: 16, height: 12, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const opaque = await sharp(original).ensureAlpha().png().toBuffer();
  await assert.rejects(
    compositeProtectedSubject(original, original, original),
    /no transparency/,
  );
  await assert.rejects(
    compositeProtectedSubject(original, opaque, original),
    /isolate a subject/,
  );
});
