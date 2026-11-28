import sharp from "sharp";

// Preserve the generated sheet and independent discrete angle frames; not 3D.
export async function splitRotationFrames(image) {
  const { width, height } = await sharp(image).metadata();
  if (!width || !height || width < 64 || height < 64)
    throw new Error("The rotation sheet is too small.");
  const w = Math.floor(width / 2),
    h = Math.floor(height / 2);
  return Promise.all(
    [0, 90, 180, 270].map(async (angle, i) => ({
      angle,
      buffer: await sharp(image)
        .extract({
          left: (i % 2) * w,
          top: Math.floor(i / 2) * h,
          width: w,
          height: h,
        })
        .png()
        .toBuffer(),
    })),
  );
}
