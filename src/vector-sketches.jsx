import { StudioSelect } from "./studio-controls";
import { Button as StudioButton } from "@ui-sdk/react/button";
import { Textarea as StudioTextarea } from "@ui-sdk/react/textarea";
import React, { useState } from "react";
import {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
} from "./components/ai-elements/artifact";
import {
  Upload,
  ArrowRight,
  Download,
  LoaderCircle,
  Scissors,
} from "lucide-react";
import { RESERVATIONS, canReserve } from "../models.js";

const readImage = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read this photo."));
    reader.readAsDataURL(file);
  });

export function VectorSketchPanel({
  assets,
  providers,
  budget,
  api,
  run,
  busy,
  refresh,
  initialSource,
}) {
  const [sourceId, setSourceId] = useState(initialSource || "");
  const [backId, setBackId] = useState("");
  const [sourceViews, setSourceViews] = useState("front-back");
  const [notes, setNotes] = useState("");
  const [groupId, setGroupId] = useState(null);
  const source = assets.find((a) => a.id === sourceId);
  const conversions = assets.filter((a) => a.vectorSketch);
  const group = groupId || conversions[0]?.vectorSketch.groupId;
  const results = ["colored", "technical"]
    .map((variant) =>
      conversions.find(
        (a) =>
          a.vectorSketch.groupId === group &&
          a.vectorSketch.variant === variant,
      ),
    )
    .filter(Boolean);
  const original = assets.find((a) => a.id === results[0]?.referenceId);
  const reservation = RESERVATIONS.vectorSketch;
  const overBudget = !canReserve(budget, "anthropic", reservation);
  const mismatch =
    !!backId && (backId === sourceId || !assets.some((a) => a.id === backId));
  async function upload(file, back = false) {
    if (!file) return;
    await run("vector-upload", async () => {
      if (
        !/^image\/(png|jpeg|webp)$/.test(file.type) ||
        file.size > 8 * 1024 * 1024
      )
        throw new Error("Choose a PNG, JPEG or WebP photo under 8 MB.");
      const asset = await api("/uploads", {
        method: "POST",
        body: {
          name: file.name.slice(0, 100),
          data: await readImage(file),
          kind: "garment",
        },
      });
      await refresh();
      if (back) {
        setBackId(asset.id);
      } else setSourceId(asset.id);
    });
  }
  async function convert() {
    await run("vector-sketch", async () => {
      const result = await api("/vector-sketches", {
        method: "POST",
        body: {
          assetId: sourceId,
          backAssetId: backId || undefined,
          sourceViews,
          notes,
        },
      });
      setGroupId(result.jobId);
      await refresh();
    });
  }
  return (
    <div className="vector-workbench">
      <section className="composer vector-composer">
        <div className="panel-heading">
          <span>Your garment</span>
          <Scissors aria-hidden="true" size={16} />
        </div>
        <h2>Photo to vector sketch</h2>
        <p>
          Turn a garment photo into a colored flat and an annotated
          black-and-white construction sketch. Both contain editable vector
          paths.
        </p>
        <p className="muted">
          For the closest outline match, use clear product photos on a plain
          light background. Check all construction details against the original.
        </p>
        <label htmlFor="vector-source">Source photo</label>
        <StudioSelect
          label="Source photo"
          id="vector-source"
          value={sourceId}
          onValueChange={(nextValue) => setSourceId(nextValue)}
          disabled={!!busy}
        >
          <option value="">Choose a saved garment image</option>
          {assets.map((a) => (
            <option key={a.id} value={a.id} data-preview={a.url}>
              {a.title}
            </option>
          ))}
        </StudioSelect>
        <label className="secondary vector-upload">
          <Upload aria-hidden="true" size={15} /> Upload garment photo
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={!!busy}
            onChange={(e) => {
              upload(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        {source && (
          <img
            className="vector-source-preview"
            src={source.url}
            alt={`Source: ${source.title}`}
          />
        )}
        <label htmlFor="vector-source-views">
          What does the source photo show?
        </label>
        <StudioSelect
          label="What does the source photo show?"
          id="vector-source-views"
          value={backId ? "front" : sourceViews}
          onValueChange={(nextValue) => setSourceViews(nextValue)}
          disabled={!!busy || !!backId}
        >
          <option value="front-back">Front and back together</option>
          <option value="front">Front only</option>
          <option value="back">Back only</option>
        </StudioSelect>
        <label htmlFor="vector-back">
          Separate back photo <span className="optional">optional</span>
        </label>
        <StudioSelect
          label="Separate back photo"
          id="vector-back"
          value={backId}
          onValueChange={(nextValue) => setBackId(nextValue)}
          disabled={!!busy}
        >
          <option value="">No separate back photo</option>
          {assets
            .filter((a) => a.id !== sourceId)
            .map((a) => (
              <option key={a.id} value={a.id} data-preview={a.url}>
                {a.title}
              </option>
            ))}
        </StudioSelect>
        <label className="secondary vector-upload">
          <Upload aria-hidden="true" size={15} /> Upload back photo
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={!!busy}
            onChange={(e) => {
              upload(e.target.files[0], true);
              e.target.value = "";
            }}
          />
        </label>
        <small>
          Use clear, straight-on photos. A missing view will be marked
          “inferred, confirm” (not treated as observed construction).
        </small>
        <label htmlFor="vector-notes">
          Construction notes <span className="optional">optional</span>
        </label>
        <StudioTextarea
          id="vector-notes"
          rows={3}
          maxLength={1200}
          value={notes}
          onValueChange={(nextValue) => setNotes(nextValue)}
          placeholder="Details to preserve or confirmed construction specifications…"
          disabled={!!busy}
        />
        <div className="generation-cost">
          <span>Both SVGs + PNG previews</span>
          <strong>${reservation.toFixed(2)} reservation</strong>
        </div>
        <StudioButton
          className="primary full"
          onClick={convert}
          data-agent-confirm="Reserves $0.20 of the Anthropic allowance to convert this garment"
          disabled={
            !source || !providers.claude || !!busy || overBudget || mismatch
          }
        >
          {busy === "vector-sketch" ? (
            <LoaderCircle aria-hidden="true" size={16} className="spin" />
          ) : (
            <Scissors aria-hidden="true" size={16} />
          )}
          {busy === "vector-sketch"
            ? "Drawing your garment…"
            : "Convert to vector sketches"}
          <ArrowRight aria-hidden="true" size={16} />
        </StudioButton>
        <p className="info-note" role="status">
          {!providers.claude
            ? "Photo conversion isn’t available right now. You can still download your saved vector sketches."
            : overBudget
              ? "Not enough AI allowance for this conversion. Ask the studio owner."
              : mismatch
                ? "Choose a different back photo or clear it to use the combined-view photo."
                : "Uses Anthropic only. No automatic retries. AI redraws can miss details—check against your photograph."}
        </p>
      </section>
      <Artifact
        className="output-panel vector-results"
        aria-label="Vector sketch results"
        aria-live="polite"
      >
        <ArtifactHeader className="panel-heading">
          <ArtifactTitle>Before and after</ArtifactTitle>
          <span>SVG vectors and PNG previews</span>
        </ArtifactHeader>
        {results.length ? (
          <>
            <h2>Latest saved conversion</h2>
            <div className="vector-comparison">
              {original && (
                <figure>
                  <img
                    src={original.url}
                    alt="Before: original garment photograph"
                  />
                  <figcaption>Before: original photograph</figcaption>
                </figure>
              )}
              {results.map((a) => (
                <figure key={a.id}>
                  <img
                    src={a.url}
                    alt={`After: ${a.vectorSketch.variant === "colored" ? "colored front and back vector flat" : "annotated front and back technical sketch"}`}
                  />
                  <figcaption>
                    {a.vectorSketch.variant === "colored"
                      ? "Colored vector flat"
                      : "Annotated construction sketch"}
                  </figcaption>
                  <div className="vector-downloads">
                    <a
                      className="secondary button-link"
                      href={a.vectorUrl}
                      download={`${a.vectorSketch.variant}-flat.svg`}
                    >
                      <Download aria-hidden="true" size={14} /> Editable SVG
                    </a>
                    <a
                      className="text-button"
                      href={a.url}
                      download={`${a.vectorSketch.variant}-flat.png`}
                    >
                      PNG preview
                    </a>
                  </div>
                </figure>
              ))}
            </div>
            <p className="info-note">
              Saved in My work and Technical flat results. SVGs have separate
              front/back groups and named paths for panels, seams, stitching and
              hardware. Open them in a vector editor to refine.
            </p>
          </>
        ) : (
          <div className="vector-empty">
            <Scissors aria-hidden="true" size={36} />
            <h2>Your garment, drawn in detail</h2>
            <p>
              Upload a photograph and preserve its silhouette, collar, pockets,
              seams and closures as clean vector geometry.
            </p>
            <p>
              Get a colored front/back flat and a labeled construction sketch in
              one conversion.
            </p>
          </div>
        )}
      </Artifact>
    </div>
  );
}
