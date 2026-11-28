import test from "node:test";
import assert from "node:assert/strict";
import { imageRequest, referenceImageSize } from "./image-models.js";
import { imageReservation, MODELS, referenceEntries } from "../models.js";
import { generationSchema } from "./domain.js";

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

test("typed references are role-labelled in deterministic order and resolution changes real pixels", () => {
  const body = generationSchema.parse({
    ...brief,
    resolution: "2K",
    references: {
      avatar: "a",
      garment: "g",
      base: "b",
      graphic: "p",
      fabric: "f",
    },
    onModel: true,
  });
  assert.deepEqual(
    referenceEntries(body).map((r) => r.role),
    ["base", "garment", "fabric", "graphic", "avatar"],
  );
  const refs = referenceEntries(body).map((r) => ({
    ...r,
    url: `data:image/png;base64,${r.id}`,
  }));
  const result = imageRequest(body, refs);
  assert.equal(result.endpoint, MODELS.edit);
  assert.equal(result.input.image_urls.length, 5);
  assert.match(result.input.prompt, /Image 2 is the garment reference/);
  assert.match(result.input.prompt, /Image 5 is the avatar reference/);
  assert.match(result.input.prompt, /adult model/);
  assert.deepEqual(result.input.image_size, { width: 1536, height: 2048 });
  assert.equal(imageReservation(body), 3);
  assert.equal(imageReservation({ resolution: "2K" }), 0.16);
});

test("swap validation rejects incomplete or protected workflows before spending", () => {
  const swap = {
    ...brief,
    mode: "campaign",
    operation: "change-outfit",
    references: { base: "b", garment: "g" },
  };
  assert.equal(generationSchema.parse(swap).operation, "change-outfit");
  assert.throws(() =>
    generationSchema.parse({ ...swap, references: { base: "b" } }),
  );
  assert.throws(() =>
    generationSchema.parse({ ...swap, backgroundOnly: true }),
  );
  assert.throws(() => generationSchema.parse({ ...swap, mode: "graphic" }));
  assert.throws(() =>
    generationSchema.parse({
      ...brief,
      mode: "campaign",
      backgroundOnly: true,
      referenceId: "b",
      onModel: true,
    }),
  );
  assert.throws(() =>
    generationSchema.parse({
      ...brief,
      referenceId: "b",
      references: { base: "other" },
    }),
  );
  assert.throws(() => generationSchema.parse({ ...brief, mode: "multiview" }));
  for (const role of ["avatar", "fabric", "graphic"])
    assert.throws(() =>
      generationSchema.parse({
        ...brief,
        mode: "multiview",
        references: { [role]: "not-a-garment" },
      }),
    );
  assert.equal(
    generationSchema.parse({
      ...brief,
      mode: "multiview",
      references: { garment: "g" },
    }).mode,
    "multiview",
  );
  const avatar = generationSchema.parse({
    ...brief,
    mode: "catalog",
    operation: "change-avatar",
    references: { base: "b", avatar: "a" },
  });
  assert.match(
    imageRequest(avatar, [
      { role: "base", url: "one" },
      { role: "avatar", url: "two" },
    ]).input.prompt,
    /Replace the person/,
  );
});

test("rotation sheets are square and transparent artwork requests stay PNG", () => {
  const rotation = imageRequest(
    { ...brief, mode: "multiview", resolution: "2K" },
    "base",
  );
  assert.deepEqual(rotation.input.image_size, { width: 2048, height: 2048 });
  assert.match(rotation.input.prompt, /EXACT 2 by 2 grid/);
  const graphic = imageRequest({
    ...brief,
    mode: "graphic",
    transparent: true,
  });
  assert.equal(graphic.input.background, "transparent");
  assert.equal(graphic.input.output_format, "png");
  assert.equal(
    imageRequest({ ...brief, transparent: true }).input.background,
    "opaque",
  );
  const protected2K = referenceImageSize(768, 1024, "2K");
  assert.ok(protected2K.width * protected2K.height <= 4194304);
});

test("Catalog swaps retain the base setting without contradictory creation backdrops", () => {
  for (const operation of ["change-outfit", "change-avatar"]) {
    const result = imageRequest({ ...brief, mode: "catalog", operation }, [
      { role: "base", url: "scene" },
      {
        role: operation === "change-outfit" ? "garment" : "avatar",
        url: "replacement",
      },
    ]);
    assert.match(
      result.input.prompt,
      /Retain its original background and setting/,
    );
    assert.doesNotMatch(result.input.prompt, /clean white seamless background/);
  }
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
