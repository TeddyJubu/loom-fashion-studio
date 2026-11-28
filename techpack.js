import { RESERVATIONS } from "./models.js";

export const PACK_PAGES = [
  "Overview",
  "Sketch",
  "Construction",
  "Detail",
  "Colorways",
  "Fabric",
  "Size specification",
  "Bill of materials",
  "Graphic placement",
];
export const PACK_VISUALS = {
  Overview: {
    mode: "mockup",
    direction:
      "A front and back garment product mockup on white, preserving the reference silhouette and visible construction. No model, text or invented labels.",
  },
  Sketch: {
    mode: "cad",
    direction:
      "Front and back technical fashion flat, precise black line art on white, visible seams, no model, shading, measurements or text. Unseen construction is only a proposed interpretation.",
  },
  Construction: {
    mode: "cad",
    direction:
      "A technical construction detail sheet, close-up line drawings of the reference garment seams, closures and finishes on white. No text or fabricated measurement labels. Hidden construction is proposed, not verified.",
  },
  Detail: {
    mode: "mockup",
    direction:
      "Close-up detail study of the reference garment pockets, closures and stitching on a white background. Preserve visible details. No text, no model. A visual interpretation, not manufacturing evidence.",
  },
  Colorways: {
    mode: "mockup",
    direction:
      "An organized garment colorway concept sheet on white, consistent silhouette, construction and scale in each variant. Follow the requested colors, no text or color-code labels.",
  },
  Fabric: {
    mode: "fabric",
    direction:
      "Close-up flat textile swatch interpretation from the reference garment, showing weave and surface on a neutral background. No garment or text. Do not imply a verified composition or fabric weight.",
  },
  "Graphic placement": {
    mode: "cad",
    direction:
      "A technical garment flat showing proposed graphic placement from the reference, black line art on white with the artwork in place, no measurement labels, no text. Do not add unrequested artwork.",
  },
};
export const packTextReservation = (count = 1) =>
  Number((RESERVATIONS.techpack * count).toFixed(2));

export function inventoryForSources(garments, ids) {
  return garments.map((g) => {
    const assetId = ids.includes(g.assetId)
      ? g.assetId
      : ids.includes(g.previousAssetId)
        ? g.previousAssetId
        : "";
    return {
      ...g,
      assetId,
      previousAssetId: assetId ? undefined : g.assetId || g.previousAssetId,
    };
  });
}
export function recoverPackInventory(draft) {
  if (draft.analysis || !draft.inventoryBeforeAnalysis) return draft;
  return {
    ...draft,
    analysis: inventoryForSources(draft.inventoryBeforeAnalysis, draft.ids),
  };
}

export function addPackSource(draft, asset, newId) {
  if (draft.ids.includes(asset.id) || draft.ids.length >= 4) return draft;
  const garments = inventoryForSources(draft.garments, [
    ...draft.ids,
    asset.id,
  ]);
  if (!garments.some((g) => g.assetId === asset.id) && garments.length < 8)
    garments.push({
      id: newId,
      assetId: asset.id,
      name: (asset.title || "Garment").slice(0, 100),
      category: "",
      construction: "",
      fabric: "",
      notes: "",
    });
  return {
    ...draft,
    ids: [...draft.ids, asset.id],
    garments,
  };
}
export function removePackSource(draft, id) {
  return {
    ...draft,
    ids: draft.ids.filter((v) => v !== id),
    garments: inventoryForSources(
      draft.garments,
      draft.ids.filter((v) => v !== id),
    ),
  };
}

export function defaultTable(title) {
  const columns = {
    "Size specification": [
      "Garment",
      "Point of measure",
      "Sample size",
      "Target (cm)",
      "Tolerance (cm)",
      "Status",
    ],
    "Bill of materials": [
      "Garment",
      "Component",
      "Material / finish",
      "Quantity",
      "Supplier",
      "Status",
    ],
    Colorways: ["Garment", "Colorway", "Color / code", "Notes", "Status"],
    Fabric: [
      "Garment",
      "Material",
      "Composition",
      "Weight (g/m²)",
      "Finish",
      "Status",
    ],
  }[title];
  return columns
    ? {
        columns,
        rows: [
          columns.map((c) => (c === "Status" ? "PROPOSED / VERIFY" : "TBD")),
        ],
      }
    : undefined;
}
export function packDocument(pack) {
  return {
    ...pack,
    version: pack.version || 0,
    sources: pack.sources || [
      { id: pack.assetId, url: pack.assetUrl, title: "Source garment" },
    ],
    garments: pack.garments || [],
    sections: pack.sections.map((s, i) => ({
      ...s,
      id: s.id || `section-${i}`,
      garmentId: s.garmentId || "",
      images: s.images || [],
    })),
  };
}
export function csvTable(table) {
  const cell = (v) => {
    const s = String(v ?? "");
    return (
      '"' + (/^[=+\-@\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"'
    );
  };
  return [table.columns, ...table.rows]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
