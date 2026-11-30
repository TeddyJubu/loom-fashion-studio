import modelPhotos from "./assets/model-references/manifest.json" with { type: "json" };

export const LIBRARY_CATEGORIES = {
  cad: "CAD",
  mockup: "Mockups",
  fabric: "Fabrics",
  graphic: "Graphics",
  catalog: "Catalog",
  campaign: "Editorial",
  avatar: "Avatars",
  brushes: "Brush shapes",
};
const names = {
  cad: ["Utility jacket flat", "Everyday shirt flat", "Wide-leg trouser flat"],
  mockup: ["Clay workwear", "Indigo overshirt", "Sage everyday set"],
  fabric: ["Quiet pinstripe", "Windowpane weave", "Soft herringbone"],
  graphic: ["Botanical silhouette", "Orbit monogram study", "Cut-paper garden"],
  catalog: [
    "Warm product backdrop",
    "Cool product backdrop",
    "Stone product backdrop",
  ],
  campaign: ["Gallery light", "Courtyard study", "Modern color field"],
  avatar: ["Relaxed standing pose", "Side profile pose", "Wide stance pose"],
  brushes: [
    "Running stitch shapes",
    "Cross stitch shapes",
    "Tailor marking shapes",
  ],
};
export const LIBRARY = Object.entries(names)
  .flatMap(([category, titles]) =>
    titles.map((title, variant) => ({
      id: `${category}-${variant + 1}`,
      category,
      title,
      variant,
      format: category === "brushes" ? "PNG shape-source ZIP" : "PNG / SVG",
      license: "CC0 — original Bloom sample artwork",
      description:
        category === "brushes"
          ? "Original monochrome shape sources. Import and configure manually in a brush editor; not a native .brushset."
          : "Original vector illustration for creative reference, not a photograph or production CAD.",
      prompt: `${title}, original fashion concept; develop the reference into a refined ${LIBRARY_CATEGORIES[category].toLowerCase()} design.`,
      mode: ["brushes", "graphic"].includes(category) ? "graphic" : category,
    })),
  )
  .concat(
    modelPhotos.map((photo) => ({
      ...photo,
      category: "avatar",
      format: "JPEG photo",
      description:
        "Full-body model photo for garment mockups. Complete original framing, with a 2048px longest edge.",
      prompt:
        "Full-body fashion mockup. Use the avatar reference for the model's appearance and pose, with a clean studio background.",
      mode: "avatar",
      studioMode: "mockup",
      referenceRole: "avatar",
    })),
  );
const colors = ["#b97858", "#4c6676", "#87977e"];
export function librarySvg(item, shape = 0) {
  const v = item.variant,
    color = colors[v],
    category = item.category;
  let art;
  const jacket = `<path d="M185 175 270 130 315 160 360 130 445 175 495 345 423 370 398 280 398 600 232 600 232 280 207 370 135 345Z" fill="${category === "cad" ? "#fff" : color}" stroke="#303832" stroke-width="4"/><path d="m270 130 45 65 45-65M315 195v405M248 270h48v65h-48Zm86 0h48v65h-48Z" fill="none" stroke="#303832" stroke-width="3"/><path d="M250 565h130M156 331l45 16M430 347l45-16" fill="none" stroke="#303832" stroke-width="3"/>`;
  if (category === "fabric") {
    art = `<defs><pattern id="p" width="${v === 0 ? 32 : 70}" height="70" patternUnits="userSpaceOnUse"><rect width="70" height="70" fill="${["#e2d6bb", "#cbd2c3", "#d1cbc1"][v]}"/><path d="${["M10 0v70M14 0v70", "M0 2h70M2 0v70", "M0 0l35 35L70 0M0 35l35 35 35-35"][v]}" fill="none" stroke="${color}" stroke-width="3"/></pattern></defs><rect x="90" y="110" width="460" height="530" rx="4" fill="url(#p)"/><path d="M90 640q225-25 460 0" fill="none" stroke="#756f60" stroke-width="3"/>`;
  } else if (category === "graphic") {
    art = `<g fill="${color}" transform="rotate(${v * 24} 320 360)"><ellipse cx="320" cy="280" rx="38" ry="135"/><ellipse cx="220" cy="360" rx="38" ry="135" transform="rotate(-45 220 360)"/><ellipse cx="420" cy="360" rx="38" ry="135" transform="rotate(45 420 360)"/><path d="M312 290h16v290h-16Z"/></g><circle cx="320" cy="360" r="220" fill="none" stroke="${color}" stroke-width="3"/>`;
  } else if (category === "avatar" || category === "campaign") {
    art = `${category === "campaign" ? `<rect x="70" y="80" width="230" height="530" fill="${["#d8c5ac", "#cbd3c0", "#c4ccd0"][v]}"/><circle cx="410" cy="230" r="155" fill="#e1d8c8"/>` : ""}<g transform="translate(${v * 14} 0)"><circle cx="320" cy="150" r="43" fill="${["#8b604c", "#d2a381", "#ac7e60"][v]}"/><path d="m275 210-45 190 42 12 30-127-3 175-25 180h42l25-171 20 171h43l-23-183 1-171 34 127 40-14-50-189Z" fill="${color}" stroke="#41483f" stroke-width="3"/><path d="M299 455h85" stroke="#efebe3" stroke-width="3"/></g>`;
  } else if (category === "brushes") {
    const paths = [
      "M130 320h70m60 0h70m60 0h70",
      "m170 260 100 100m0-100L170 360m180-100 100 100m0-100L350 360",
      "M180 230v200m-100-100h200m60-100v200m-100-100h200",
    ];
    art = `<rect width="640" height="720" fill="#000"/><path d="${paths[(v + shape) % 3]}" fill="none" stroke="#fff" stroke-width="${shape === 0 ? 15 : 8}" stroke-linecap="round"/>`;
  } else if (category === "cad" && v === 2) {
    art = `<path d="M210 130h220l-5 240 35 270h-98l-43-287-42 287h-98l35-270Z" fill="#fff" stroke="#303832" stroke-width="4"/><path d="M210 175h220M320 130v220m-110-175 55 70m165-70-55 70" fill="none" stroke="#303832" stroke-width="3"/>`;
  } else {
    art = `${category === "catalog" ? `<rect x="80" y="570" width="480" height="60" fill="#d4cabc"/><ellipse cx="320" cy="650" rx="215" ry="18" fill="#ded8ca"/>` : ""}${jacket}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="720" viewBox="0 0 640 720"><rect width="640" height="720" fill="${category === "cad" ? "#fafaf7" : "#eeeae1"}"/>${art}</svg>`;
}
