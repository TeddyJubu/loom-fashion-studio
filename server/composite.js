import sharp from "sharp";

// Use only the remover's alpha channel. Its generated RGB never touches the
// garment: opaque subject pixels come directly from the decoded original.
export async function compositeProtectedSubject(original, cutout, background) {
  const { data: rgba, info } = await sharp(original, {
    limitInputPixels: 16000000,
  })
    .rotate()
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (!(await sharp(cutout).metadata()).hasAlpha)
    throw new Error(
      "Background removal returned no transparency; original is unchanged.",
    );
  const alpha = await sharp(cutout)
    .extractChannel("alpha")
    .resize(width, height, { fit: "fill" })
    .raw()
    .toBuffer();
  const bg = await sharp(background)
    .resize(width, height, { fit: "cover" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer();
  const output = Buffer.alloc(width * height * 3);
  let protectedPixels = 0;
  let subjectCoverage = 0;
  let backgroundPixels = 0;
  for (let p = 0; p < alpha.length; p++) {
    // Near-opaque mask interiors remain exact; blend only the subject edge.
    const mask = alpha[p] >= 250 ? 255 : alpha[p] <= 5 ? 0 : alpha[p];
    const a = Math.round((mask * rgba[p * 4 + 3]) / 255);
    alpha[p] = a;
    subjectCoverage += a / 255;
    if (a === 0) backgroundPixels++;
    if (a === 255) protectedPixels++;
    for (let c = 0; c < 3; c++) {
      const offset = p * 3 + c;
      output[offset] =
        a === 255
          ? rgba[p * 4 + c]
          : Math.round((rgba[p * 4 + c] * a + bg[offset] * (255 - a)) / 255);
    }
  }
  const pixels = width * height;
  if (subjectCoverage < pixels * 0.01 || backgroundPixels < pixels * 0.005)
    throw new Error(
      "Could not isolate a subject reliably. Try a clearer photo.",
    );
  return {
    image: await sharp(output, { raw: { width, height, channels: 3 } })
      .png()
      .toBuffer(),
    mask: await sharp(alpha, { raw: { width, height, channels: 1 } })
      .png()
      .toBuffer(),
    background: await sharp(bg, { raw: { width, height, channels: 3 } })
      .png()
      .toBuffer(),
    width,
    height,
    protectedPixels,
  };
}
