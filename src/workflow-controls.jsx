import { Button as StudioButton } from "@ui-sdk/react/button";
import { Input as StudioInput } from "@ui-sdk/react/input";
import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Mic,
  MicOff,
  ChevronLeft,
  ChevronRight,
  Upload,
  RotateCcw,
} from "lucide-react";

export function DictationButton({ onText, onError }) {
  const recognition = useRef(null);
  const [listening, setListening] = useState(false);
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => () => recognition.current?.abort(), []);
  function toggle() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    if (!Speech) {
      onError(
        "Dictation is unavailable in this browser. Type your brief instead.",
      );
      return;
    }
    const session = new Speech();
    recognition.current = session;
    session.lang = navigator.language || "en-US";
    session.interimResults = false;
    session.onstart = () => setListening(true);
    session.onend = () => setListening(false);
    session.onerror = (e) => {
      setListening(false);
      onError(`Dictation stopped (${e.error}). You can still type your brief.`);
    };
    session.onresult = (e) =>
      onText(
        Array.from(e.results)
          .map((r) => r[0].transcript)
          .join(" "),
      );
    try {
      session.start();
    } catch {
      onError(
        "Microphone unavailable. Check browser permission or type your brief.",
      );
    }
  }
  return (
    <StudioButton
      className="text-button"
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      title={
        !Speech
          ? "Speech recognition is not supported here"
          : "Use your browser's speech recognition"
      }
    >
      {listening ? <MicOff size={15} /> : <Mic size={15} />}
      {listening ? "Stop dictation" : "Dictate"}
    </StudioButton>
  );
}

export function ReferenceInputs({
  assets,
  references,
  onChange,
  onUpload,
  mode,
}) {
  const [shelf, setShelf] = useState("all");
  return (
    <section className="typed-references">
      <h3>Build with references</h3>
      <p className="muted">
        Assign each image a job. The base above sets your starting scene; these
        images guide its details.
      </p>
      <label>
        Reference shelf
        <select value={shelf} onChange={(e) => setShelf(e.target.value)}>
          <option value="all">All owned images</option>
          <option value="upload">Uploads</option>
          <option value="avatar">Saved avatars</option>
          <option value="fabric">Fabrics</option>
          <option value="graphic">Graphics</option>
          <option value="garment">Garments</option>
        </select>
      </label>
      {["garment", "fabric", "graphic", "avatar"].map((role) => {
        const chosen = assets.find((a) => a.id === references[role]);
        const options = assets.filter(
          (a) =>
            a.id === references[role] ||
            shelf === "all" ||
            (shelf === "upload"
              ? a.mode === "upload"
              : a.kind === shelf ||
                a.mode === shelf ||
                (shelf === "garment" &&
                  ["mockup", "cad", "catalog"].includes(a.mode))),
        );
        return (
          <div className="reference-role" key={role}>
            <label>
              {role === "avatar"
                ? "Avatar / model appearance"
                : role[0].toUpperCase() + role.slice(1)}
              <select
                aria-label={`${role} reference`}
                value={references[role] || ""}
                onChange={(e) => onChange(role, e.target.value || undefined)}
              >
                <option value="">No {role} reference</option>
                {references[role] && !chosen && (
                  <option value={references[role]}>
                    Unavailable — choose another
                  </option>
                )}
                {options.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
            <StudioButton
              className="icon-button"
              title={`Upload ${role}`}
              aria-label={`Upload ${role} reference`}
              onClick={() => onUpload(role)}
            >
              <Upload size={16} />
            </StudioButton>
            {chosen && (
              <img src={chosen.url} alt={`${role} reference preview`} />
            )}
          </div>
        );
      })}
      {["campaign", "catalog"].includes(mode) && (
        <small>
          Avatar appearance and garment fidelity are reference-guided, not
          guaranteed. Background-only protection keeps the original pose
          instead.
        </small>
      )}
    </section>
  );
}

export function ShotControls({
  operation,
  onOperation,
  onModel,
  setOnModel,
  mode,
}) {
  if (!["campaign", "catalog"].includes(mode)) return null;
  return (
    <div className="shot-controls">
      <label>
        What are we changing?
        <select value={operation} onChange={(e) => onOperation(e.target.value)}>
          <option value="create">Create a scene</option>
          <option value="change-outfit">Change outfit</option>
          <option value="change-avatar">Change avatar</option>
        </select>
      </label>
      {operation === "change-outfit" && (
        <p className="info-note">
          Choose the original scene above and a new Garment reference below. The
          edit keeps the scene and model while changing their outfit.
        </p>
      )}
      {operation === "change-avatar" && (
        <p className="info-note">
          Choose the original scene above and an Avatar reference below. The
          edit changes the model while retaining the outfit and setting.
        </p>
      )}
      {operation === "create" && mode === "catalog" && (
        <label className="check-label">
          <input
            type="checkbox"
            checked={onModel}
            onChange={(e) => setOnModel(e.target.checked)}
          />
          On model · show the garment being worn
        </label>
      )}
    </div>
  );
}

const TOUR = [
  [
    "A brief is your starting point",
    "Describe the silhouette, fabric and details on Home or in Design studio. Dictate if your browser supports it. Your draft stays here when you return.",
  ],
  [
    "Give every reference a role",
    "Use a base image for the scene, a garment for its clothing, fabric for material, graphic for artwork and an avatar for model appearance. Upload your own or choose from your shelf.",
  ],
  [
    "Choose your output",
    "Choose a design room, art direction, aspect ratio and 1K or 2K output. The reservation updates before you generate. Higher resolution and extra references reserve more of your allowance.",
  ],
  [
    "Refine without losing your trail",
    "Open a result to annotate, place graphics or text, use it as another reference and compare revisions. Local composition does not call an AI provider.",
  ],
  [
    "Build a scene or explore angles",
    "Campaign and E-commerce can change outfit or avatar. Use one reference with Protect garment for background-only edits. Rotation produces four discrete AI views you can drag through, not a 3D mesh.",
  ],
];
export function TutorialModal({ onClose, onStart }) {
  const [step, setStep] = useState(0);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="workflow-modal tutorial-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Bloom quick start"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-heading">
          <span className="eyebrow">
            BLOOM QUICK START · {step + 1}/{TOUR.length}
          </span>
          <StudioButton
            className="icon-button"
            aria-label="Close tutorial"
            onClick={onClose}
          >
            <X size={20} />
          </StudioButton>
        </div>
        <h2>{TOUR[step][0]}</h2>
        <p>{TOUR[step][1]}</p>
        <div className="tutorial-progress">
          {TOUR.map((_, i) => (
            <StudioButton
              key={i}
              aria-label={`Tutorial step ${i + 1}`}
              className={i === step ? "active" : ""}
              onClick={() => setStep(i)}
            />
          ))}
        </div>
        <div className="detail-actions">
          <StudioButton
            className="secondary"
            disabled={!step}
            onClick={() => setStep(step - 1)}
          >
            Back
          </StudioButton>
          {step < TOUR.length - 1 ? (
            <StudioButton className="primary" onClick={() => setStep(step + 1)}>
              Next <ChevronRight size={16} />
            </StudioButton>
          ) : (
            <StudioButton className="primary" onClick={onStart}>
              Start designing
            </StudioButton>
          )}
        </div>
      </section>
    </div>
  );
}

export function RotationViewer({ asset }) {
  const [index, setIndex] = useState(0);
  const start = useRef(null);
  const frames = asset.frames || [];
  function move(n) {
    setIndex((v) => (v + n + frames.length) % frames.length);
  }
  useEffect(() => setIndex(0), [asset.id]);
  if (!frames.length) return <img src={asset.url} alt={asset.title} />;
  return (
    <div
      className="rotation-viewer"
      tabIndex={0}
      role="group"
      aria-label="Four-angle garment turntable"
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          if (e.key === "Home") setIndex(0);
          else if (e.key === "End") setIndex(frames.length - 1);
          else move(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onPointerDown={(e) => {
        if (e.target.closest("button")) return;
        start.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (
          start.current !== null &&
          Math.abs(e.clientX - start.current) > 28
        ) {
          move(e.clientX > start.current ? 1 : -1);
          start.current = e.clientX;
        }
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
    >
      <img
        src={frames[index]?.url}
        alt={`${asset.title} — ${frames[index]?.angle} degree view`}
        draggable="false"
      />
      <div className="angle-controls">
        <StudioButton
          className="icon-button"
          aria-label="Previous angle"
          onClick={() => move(-1)}
        >
          <ChevronLeft size={20} />
        </StudioButton>
        <strong aria-live="polite">{frames[index]?.angle}°</strong>
        <StudioButton
          className="icon-button"
          aria-label="Next angle"
          onClick={() => move(1)}
        >
          <ChevronRight size={20} />
        </StudioButton>
      </div>
      <div className="angle-tabs">
        {frames.map((f, i) => (
          <StudioButton
            key={f.angle}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          >
            {f.angle}°
          </StudioButton>
        ))}
      </div>
      <small>
        Drag, click an angle, or use ← →. Four discrete AI views; not a 3D
        model. Inspect panel consistency.
      </small>
    </div>
  );
}

export function RevisionCompare({ assets, mode }) {
  const choices = [
    ...assets.filter((a) => a.mode === mode),
    ...assets.filter((a) => a.mode !== mode),
  ];
  const [left, setLeft] = useState(
    assets.find((a) => a.id === choices[0]?.referenceId)?.id ||
      choices[1]?.id ||
      choices[0]?.id ||
      "",
  );
  const [right, setRight] = useState(choices[0]?.id || "");
  return (
    <div className="revision-comparison">
      {[
        ["Before / source", left, setLeft],
        ["After / revision", right, setRight],
      ].map(([label, id, change]) => {
        const asset = assets.find((a) => a.id === id),
          parent = assets.find((a) => a.id === asset?.referenceId);
        return (
          <figure key={label}>
            <label>
              {label}
              <select value={id} onChange={(e) => change(e.target.value)}>
                {choices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </label>
            {asset && <img src={asset.url} alt={`${label}: ${asset.title}`} />}
            <figcaption>
              {parent
                ? `Based on ${parent.title}`
                : asset?.referenceId
                  ? "Original source removed from gallery"
                  : "Original / uploaded reference"}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

export function RevisionTrail({ assets, asset, onSelect }) {
  let root = asset;
  const seen = new Set([root.id]);
  while (root.referenceId) {
    const parent = assets.find((a) => a.id === root.referenceId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    root = parent;
  }
  const rows = [],
    visited = new Set();
  function visit(item, depth) {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    rows.push({ item, depth });
    assets
      .filter((a) => a.referenceId === item.id)
      .forEach((child) => visit(child, depth + 1));
  }
  visit(root, 0);
  return (
    <section className="revision-trail">
      <h3>Revision trail</h3>
      {rows.map(({ item, depth }) => (
        <StudioButton
          key={item.id}
          className={item.id === asset.id ? "current" : ""}
          style={{ marginLeft: Math.min(depth, 5) * 12 }}
          onClick={() => onSelect(item)}
        >
          {depth ? "↳ " : ""}
          {item.title}
          {item.id === asset.id ? " · current" : ""}
        </StudioButton>
      ))}
    </section>
  );
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image could not be opened."));
    image.src = url;
  });
}
export function CompositionEditor({
  source,
  assets,
  initial,
  onSave,
  onClose,
  busy,
  onError,
}) {
  const [recipe, setRecipe] = useState({
    graphicId: "",
    text: "",
    x: 50,
    y: 40,
    scale: 30,
    rotation: 0,
    fontSize: 48,
    color: "#111111",
    textX: 50,
    textY: 75,
    ...initial,
  });
  const [loaded, setLoaded] = useState(null),
    [dirty, setDirty] = useState(false),
    [loadError, setLoadError] = useState(null),
    [loadAttempt, setLoadAttempt] = useState(0),
    [renderedKey, setRenderedKey] = useState("");
  const imageKey = JSON.stringify([source.url, recipe.graphicId]);
  const renderKey = JSON.stringify([imageKey, recipe]);
  const ready = loaded?.key === imageKey;
  const rendered = ready && renderedKey === renderKey;
  const canvas = useRef(),
    drag = useRef(false);
  function update(field, value) {
    setDirty(true);
    setRecipe((r) => ({ ...r, [field]: value }));
  }
  const close = () => {
    if (
      !busy &&
      (!dirty ||
        confirm(
          "Close without saving your composition? You can download a PNG first.",
        ))
    )
      onClose();
  };
  useEffect(() => {
    const beforeUnload = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const escape = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", escape, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", escape, true);
    };
  }, [dirty, busy, onClose]);
  useEffect(() => {
    if (ready) return;
    let live = true;
    setLoadError(null);
    Promise.all([
      loadImage(source.url),
      recipe.graphicId
        ? loadImage(assets.find((a) => a.id === recipe.graphicId)?.url || "")
        : null,
    ])
      .then(([base, graphic]) => {
        if (!live) return;
        setLoaded({ key: imageKey, base, graphic });
      })
      .catch(
        (e) => live && setLoadError({ key: imageKey, message: e.message }),
      );
    return () => {
      live = false;
    };
  }, [imageKey, loadAttempt]);
  useEffect(() => {
    if (!ready) return;
    const c = canvas.current,
      ctx = c.getContext("2d"),
      { base, graphic } = loaded;
    const factor = Math.min(
      1,
      2048 / Math.max(base.naturalWidth, base.naturalHeight),
    );
    c.width = Math.round(base.naturalWidth * factor);
    c.height = Math.round(base.naturalHeight * factor);
    ctx.drawImage(base, 0, 0, c.width, c.height);
    if (graphic) {
      const w = (c.width * recipe.scale) / 100,
        h = (w * graphic.naturalHeight) / graphic.naturalWidth;
      ctx.save();
      ctx.translate((c.width * recipe.x) / 100, (c.height * recipe.y) / 100);
      ctx.rotate((recipe.rotation * Math.PI) / 180);
      ctx.drawImage(graphic, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    if (recipe.text) {
      ctx.fillStyle = recipe.color;
      ctx.font = `600 ${(recipe.fontSize * c.width) / 1024}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(
        recipe.text,
        (c.width * recipe.textX) / 100,
        (c.height * recipe.textY) / 100,
        c.width * 0.95,
      );
    }
    setRenderedKey(renderKey);
  }, [ready, recipe, loaded]);
  async function save() {
    if (!rendered) return;
    try {
      await onSave({
        name: `${source.title} — composition`.slice(0, 100),
        data: canvas.current.toDataURL("image/png"),
        parentId: source.id,
        kind: source.kind || "garment",
        placement: { ...recipe, graphicId: recipe.graphicId || undefined },
      });
    } catch (e) {
      onError(e.message);
    }
  }
  const ranges = [
    ["x", "Graphic X", 0, 100],
    ["y", "Graphic Y", 0, 100],
    ["scale", "Graphic width %", 5, 100],
    ["rotation", "Graphic rotation", -180, 180],
    ["textX", "Text X", 0, 100],
    ["textY", "Text Y", 0, 100],
    ["fontSize", "Text size", 8, 200],
  ];
  return (
    <div className="modal-backdrop composition-backdrop" onClick={close}>
      <section
        className="workflow-modal composition-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Graphic and text placement"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-heading">
          <h2>Place your artwork</h2>
          <StudioButton
            className="icon-button"
            onClick={close}
            aria-label="Close placement editor"
          >
            <X size={20} />
          </StudioButton>
        </div>
        <div className="composition-layout">
          <div>
            {!ready && (
              <div
                className="empty"
                role={loadError?.key === imageKey ? "alert" : "status"}
              >
                <p>
                  {loadError?.key === imageKey
                    ? "This artwork could not be loaded. Retry to update the preview."
                    : "Loading artwork…"}
                </p>
                {loadError?.key === imageKey && (
                  <StudioButton
                    className="secondary"
                    onClick={() => setLoadAttempt((n) => n + 1)}
                  >
                    Retry artwork
                  </StudioButton>
                )}
              </div>
            )}
            <canvas
              ref={canvas}
              hidden={!ready}
              aria-label="Composition preview"
              onPointerDown={(e) => {
                drag.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                setDirty(true);
                const rect = e.currentTarget.getBoundingClientRect();
                setRecipe((r) => ({
                  ...r,
                  x: Math.max(
                    0,
                    Math.min(100, ((e.clientX - rect.left) / rect.width) * 100),
                  ),
                  y: Math.max(
                    0,
                    Math.min(100, ((e.clientY - rect.top) / rect.height) * 100),
                  ),
                }));
              }}
              onPointerUp={() => (drag.current = false)}
              onPointerCancel={() => (drag.current = false)}
            />
            <small>
              Drag artwork or use the controls. Export is a flattened PNG, up to
              2048px; the placement recipe is saved for reopening.
            </small>
          </div>
          <div className="composition-controls">
            <label>
              Graphic layer
              <select
                value={recipe.graphicId}
                onChange={(e) => update("graphicId", e.target.value)}
              >
                <option value="">Text only</option>
                {assets
                  .filter((a) => a.id !== source.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Text
              <StudioInput
                maxLength={300}
                value={recipe.text}
                onValueChange={(nextValue) => update("text", nextValue)}
              />
            </label>
            <label>
              Text color
              <input
                type="color"
                value={recipe.color}
                onChange={(e) => update("color", e.target.value)}
              />
            </label>
            {ranges.map(([key, label, min, max]) => (
              <label key={key}>
                {label} · {Math.round(recipe[key])}
                <input
                  aria-label={label}
                  type="range"
                  min={min}
                  max={max}
                  value={recipe[key]}
                  onChange={(e) => update(key, Number(e.target.value))}
                />
              </label>
            ))}
            <StudioButton
              className="primary"
              disabled={
                !rendered || busy || (!recipe.graphicId && !recipe.text.trim())
              }
              onClick={save}
            >
              Save composition
            </StudioButton>
            <StudioButton
              className="secondary"
              disabled={!rendered}
              onClick={() => {
                const a = document.createElement("a");
                a.href = canvas.current.toDataURL("image/png");
                a.download = "bloom-composition.png";
                a.click();
              }}
            >
              Download PNG
            </StudioButton>
            <small>
              Local composition · no AI charge. For AI integration, use the
              saved composition as a reference.
            </small>
          </div>
        </div>
      </section>
    </div>
  );
}
