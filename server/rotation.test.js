import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { splitRotationFrames } from "./rotation.js";

test("a four-panel rotation sheet retains the correct independent pixels and angles", async () => {
  const colors = ["#ff0000", "#00ff00", "#0000ff", "#ffff00"];
  const panels = await Promise.all(
    colors.map((background) =>
      sharp({ create: { width: 40, height: 40, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  );
  const sheet = await sharp({
    create: { width: 80, height: 80, channels: 3, background: "white" },
  })
    .composite(
      panels.map((input, i) => ({
        input,
        left: (i % 2) * 40,
        top: Math.floor(i / 2) * 40,
      })),
    )
    .png()
    .toBuffer();
  const frames = await splitRotationFrames(sheet);
  assert.deepEqual(
    frames.map((f) => f.angle),
    [0, 90, 180, 270],
  );
  for (let i = 0; i < frames.length; i++) {
    assert.deepEqual(
      await sharp(frames[i].buffer).removeAlpha().raw().toBuffer(),
      await sharp(panels[i]).removeAlpha().raw().toBuffer(),
    );
  }
  await assert.rejects(() => splitRotationFrames(panels[0]), /too small/);
});
