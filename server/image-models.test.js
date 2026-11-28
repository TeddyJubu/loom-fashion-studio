import test from "node:test";
import assert from "node:assert/strict";
import { imageRequest, referenceImageSize } from "./image-models.js";
import { imageReservation, MODELS } from "../models.js";

const brief = {
  mode: "mockup",
  prompt: "A charcoal wool blazer, front and back",
  style: "Studio",
  aspect: "portrait",
  count: 1,
};
test("Microsoft model requests follow the documented MAI contracts", () => {
  const generated = imageRequest(brief);
  assert.equal(
    generated.endpoint,
    "microsoft/mai-image-2.7/flash/text-to-image",
  );
  assert.equal(generated.input.resolution, "1K");
  assert.deepEqual(generated.input.image_size, { width: 768, height: 1024 });
  const edited = imageRequest(brief, "data:image/png;base64,abc");
  assert.equal(edited.endpoint, "microsoft/mai-image-2.7/edit");
  assert.deepEqual(edited.input.image_urls, ["data:image/png;base64,abc"]);
  for (const unsupported of [
    "image_url",
    "num_images",
    "num_inference_steps",
    "aspect_ratio",
  ]) {
    assert.equal(Object.hasOwn(edited.input, unsupported), false);
    assert.equal(Object.hasOwn(generated.input, unsupported), false);
  }
  assert.equal(MODELS.text, "claude-haiku-5-5");
});
test("protected scene edits retain source proportions and use MAI edit, never a legacy generator", () => {
  const size = referenceImageSize(442, 650);
  assert.ok(size.width >= 768 && size.height >= 768);
  assert.ok(size.width * size.height <= 4194304);
  assert.ok(Math.abs(size.width / size.height - 442 / 650) < 0.02);
  assert.throws(() => referenceImageSize(100, 2000), /too panoramic/);
  const request = imageRequest(
    { ...brief, mode: "campaign", backgroundOnly: true },
    "reference",
    size,
  );
  assert.equal(request.endpoint, "microsoft/mai-image-2.7/edit");
  assert.deepEqual(request.input.image_size, size);
  assert.match(request.input.prompt, /EXACTLY the same position/);
  assert.equal(imageReservation({}), 0.04);
  assert.equal(imageReservation({ referenceId: "ref" }), 0.15);
  assert.equal(
    imageReservation({ referenceId: "ref", backgroundOnly: true }),
    0.25,
  );
});
