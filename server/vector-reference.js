import sharp from "sharp";
import { contours } from "d3-contour";
import simplify from "simplify-js";

const area = (ring) =>
  Math.abs(
    ring.reduce((sum, p, i) => {
      const q = ring[(i + 1) % ring.length];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2,
  );

// Candidate contour guidance for a single foreground object on near-white.
// The vision response must additionally confirm it is ONLY the garment, not
// a person/hanger/background object, before the server uses this contour.
async function frame(block, region, name) {
  const bytes = Buffer.from(block.source.data, "base64");
  const cropped = region
    ? await sharp(bytes).extract(region).toBuffer()
    : bytes;
  const input = sharp(cropped).flatten({ background: "white" });
  const check = await input
    .clone()
    .resize(32, 32, { fit: "fill" })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer();
  for (const i of [0, 31, 31 * 32, 32 * 32 - 1])
    if (Math.min(...check.subarray(i * 3, i * 3 + 3)) < 235) return null;
  // Reject clipped objects BEFORE trimming/adding margins. Testing corners
  // alone misses a sleeve that crosses a combined photo's midpoint crop.
  const { data: original, info } = await input
    .clone()
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const foreground = (x, y) => {
    const i = (y * info.width + x) * 3;
    return Math.min(original[i], original[i + 1], original[i + 2]) < 225;
  };
  for (let x = 0; x < info.width; x++)
    if (foreground(x, 0) || foreground(x, info.height - 1)) return null;
  for (let y = 0; y < info.height; y++)
    if (foreground(0, y) || foreground(info.width - 1, y)) return null;
  const normalized = (scale = 1) =>
    input
      .clone()
      .trim({ background: "#ffffff", threshold: 25 })
      .resize(352 * scale, 452 * scale, { fit: "contain", background: "white" })
      .extend({
        top: 24 * scale,
        bottom: 24 * scale,
        left: 24 * scale,
        right: 24 * scale,
        background: "white",
      });
  const photo = await normalized().png().toBuffer();
  const pixels = await sharp(photo)
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer();
  const mask = new Uint8Array(400 * 500);
  for (let i = 0; i < mask.length; i++)
    mask[i] =
      Math.min(pixels[i * 3], pixels[i * 3 + 1], pixels[i * 3 + 2]) < 215
        ? 1
        : 0;
  const polygons = contours().size([400, 500]).thresholds([0.5])(mask)[0]
    .coordinates;
  const rings = polygons
    .map((polygon) => polygon[0])
    .sort((a, b) => area(b) - area(a));
  if (!rings.length) return null;
  const size = area(rings[0]);
  if (
    size < 10000 ||
    size > 150000 ||
    rings.slice(1).some((r) => area(r) > size * 0.12)
  )
    return null;
  const points = simplify(
    rings[0].map(([x, y]) => ({ x, y })),
    0.9,
    true,
  );
  // Bound complexity so the source contour remains a practical editable path.
  if (points.length > 500 || points.length < 6) return null;
  const d =
    points
      .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(" ") + " Z";
  let grid =
    '<svg width="400" height="500" xmlns="http://www.w3.org/2000/svg">';
  for (let x = 50; x < 400; x += 50)
    grid += `<path d="M${x} 20V480" stroke="#266ba5" stroke-opacity=".25"/><text x="${x}" y="15" font-size="10">${x}</text>`;
  for (let y = 50; y < 500; y += 50)
    grid += `<path d="M20 ${y}H380" stroke="#266ba5" stroke-opacity=".25"/><text x="2" y="${y}" font-size="10">${y}</text>`;
  grid += "</svg>";
  const guide = await sharp(photo)
    .composite([{ input: Buffer.from(grid) }])
    .jpeg({ quality: 92 })
    .toBuffer();
  // A higher-resolution view of small upper-center construction helps vision
  // distinguish overlapping leaves/flaps. It is NOT a new garment view;
  // the accompanying bounds retain the exact original drawing coordinates.
  const detailRegion = { left: 100, top: 20, width: 200, height: 280 };
  // Reframe directly from the original source at 4x, rather than enlarging
  // the 400px JPEG and its grid; otherwise small edges are already lost.
  const highResolution = await normalized(4).png().toBuffer();
  const detail = await sharp(highResolution)
    .extract(
      Object.fromEntries(
        Object.entries(detailRegion).map(([k, v]) => [k, v * 4]),
      ),
    )
    .jpeg({ quality: 95 })
    .toBuffer();
  const lowerRegion = { left: 0, top: 260, width: 400, height: 240 };
  const lower = await sharp(highResolution)
    .extract(
      Object.fromEntries(
        Object.entries(lowerRegion).map(([k, v]) => [k, v * 4]),
      ),
    )
    .resize(1200, 720)
    .jpeg({ quality: 95 })
    .toBuffer();
  return {
    name,
    d,
    detailRegion,
    lowerRegion,
    lowerImage: {
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: lower.toString("base64"),
      },
    },
    detailImage: {
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: detail.toString("base64"),
      },
    },
    image: {
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: guide.toString("base64"),
      },
    },
  };
}

export async function prepareVectorReferences(images, body) {
  const result = [];
  if (body.backAssetId) {
    for (const [i, name] of ["front", "back"].entries())
      result.push(await frame(images[i], null, name));
  } else if (body.sourceViews !== "front-back")
    result.push(await frame(images[0], null, body.sourceViews));
  else {
    const { width, height } = await sharp(
      Buffer.from(images[0].source.data, "base64"),
    ).metadata();
    // Avoid guessing the arrangement of ambiguous combined layouts.
    if (width / height > 1.5) {
      const half = Math.floor(width / 2);
      result.push(
        await frame(
          images[0],
          { left: 0, top: 0, width: half, height },
          "left",
        ),
      );
      result.push(
        await frame(
          images[0],
          { left: half, top: 0, width: width - half, height },
          "right",
        ),
      );
    }
  }
  return result.filter(Boolean);
}
