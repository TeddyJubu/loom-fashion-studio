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
  const uniformBlend = await sharp(original).ensureAlpha(0.5).png().toBuffer();
  await assert.rejects(
    compositeProtectedSubject(original, uniformBlend, original),
    /isolate a subject/,
  );
});

test("original transparent pixels cannot become opaque when the remover covers them", async () => {
  const pixels = Buffer.alloc(4 * 4 * 4);
  const mask = Buffer.alloc(4 * 4 * 4);
  for (let p = 0; p < 16; p++) {
    pixels.set([200, 100, 50, p === 2 ? 0 : p === 3 ? 128 : 255], p * 4);
    mask.set([255, 0, 255, p < 8 ? 255 : 0], p * 4);
  }
  const original = await sharp(pixels, {
    raw: { width: 4, height: 4, channels: 4 },
  })
    .png()
    .toBuffer();
  const cutout = await sharp(mask, {
    raw: { width: 4, height: 4, channels: 4 },
  })
    .png()
    .toBuffer();
  const background = await sharp({
    create: {
      width: 4,
      height: 4,
      channels: 3,
      background: { r: 10, g: 30, b: 60 },
    },
  })
    .png()
    .toBuffer();
  const result = await compositeProtectedSubject(original, cutout, background);
  const output = await sharp(result.image).raw().toBuffer();
  assert.deepEqual([...output.subarray(6, 9)], [10, 30, 60]);
  assert.deepEqual([...output.subarray(0, 3)], [200, 100, 50]);
  assert.equal(output[9], Math.round((200 * 128 + 10 * 127) / 255));
  assert.equal(result.protectedPixels, 6);
});

test("a well-isolated translucent subject does not require opaque pixels", async () => {
  const original = await sharp({
    create: {
      width: 16,
      height: 12,
      channels: 4,
      background: { r: 200, g: 100, b: 50, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  const rgba = Buffer.alloc(16 * 12 * 4);
  for (let p = 60; p <= 120; p++) rgba.set([255, 0, 255, 255], p * 4);
  const cutout = await sharp(rgba, {
    raw: { width: 16, height: 12, channels: 4 },
  })
    .png()
    .toBuffer();
  const background = await sharp({
    create: { width: 16, height: 12, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const result = await compositeProtectedSubject(original, cutout, background);
  assert.equal(result.protectedPixels, 0);
  const output = await sharp(result.image).raw().toBuffer();
  assert.equal(output[60 * 3], Math.round((200 * 128 + 255 * 127) / 255));
});
