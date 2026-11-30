import { Card } from "./components/ui/card";
import { Button as StudioButton } from "@ui-sdk/react/button";
import { Textarea as StudioTextarea } from "@ui-sdk/react/textarea";
import { Input as StudioInput } from "@ui-sdk/react/input";
import React, { useEffect, useState } from "react";
import { studioStorage } from "./storage.js";
import {
  Plus,
  X,
  FileText,
  Download,
  Sparkles,
  LoaderCircle,
  Save,
  Upload,
} from "lucide-react";
import {
  PACK_PAGES,
  PACK_VISUALS,
  defaultTable,
  packDocument,
  packTextReservation,
  csvTable,
  addPackSource,
  removePackSource,
  inventoryForSources,
  recoverPackInventory,
} from "../techpack.js";
import { RESERVATIONS, imageReservation, canReserve } from "../models.js";

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const uid = () => crypto.randomUUID();
const affordable = (budget, cost, provider = "anthropic") =>
  canReserve(budget, provider, cost);
function download(text, type, name) {
  const u = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  URL.revokeObjectURL(u);
}
function loadDraft() {
  try {
    return JSON.parse(studioStorage.getItem("bloom-techpack-draft-v2")) || {};
  } catch {
    return {};
  }
}
function Inventory({
  garments,
  sources,
  onChange,
  label = "Garment inventory",
}) {
  const edit = (i, key, value) =>
    onChange(
      garments.map((g, j) =>
        i === j
          ? {
              ...g,
              [key]: value,
              ...(key === "assetId" ? { previousAssetId: undefined } : {}),
            }
          : g,
      ),
    );
  return (
    <div className="tp-inventory" role="group" aria-label={label}>
      <h3>{label}</h3>
      <p className="muted">
        Review the visible details and unknowns. Multiple reference views can
        describe one garment.
      </p>
      {garments.map((g, i) => (
        <article key={g.id} className="tp-item">
          <div className="inline-actions">
            <strong>Garment {i + 1}</strong>
            <StudioButton
              type="button"
              className="icon-button"
              aria-label={`Remove garment ${i + 1}`}
              onClick={() => onChange(garments.filter((_, j) => i !== j))}
            >
              <X size={15} />
            </StudioButton>
          </div>
          <label>
            Name
            <StudioInput
              aria-label={`Garment ${i + 1} name`}
              maxLength={100}
              value={g.name}
              onValueChange={(nextValue) => edit(i, "name", nextValue)}
            />
          </label>
          <label>
            Primary view
            <select
              value={g.assetId}
              onChange={(e) => edit(i, "assetId", e.target.value)}
            >
              <option value="">Choose a primary view…</option>
              {sources.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </label>
          {["category", "construction", "fabric", "notes"].map((key) => (
            <label key={key}>
              {key[0].toUpperCase() + key.slice(1)}
              <StudioTextarea
                aria-label={`Garment ${i + 1} ${key}`}
                rows={key === "construction" ? 3 : 2}
                maxLength={
                  key === "fabric" ? 500 : key === "category" ? 100 : 1000
                }
                value={g[key] || ""}
                onValueChange={(nextValue) => edit(i, key, nextValue)}
              />
            </label>
          ))}
        </article>
      ))}
      <StudioButton
        type="button"
        className="secondary"
        disabled={!sources.length || garments.length >= 8}
        onClick={() =>
          onChange([
            ...garments,
            {
              id: uid(),
              assetId: sources[0].id,
              name: `Garment ${garments.length + 1}`,
              category: "",
              construction: "",
              fabric: "",
              notes: "",
            },
          ])
        }
      >
        <Plus size={15} /> Add garment
      </StudioButton>
    </div>
  );
}

export function TechPackBuilder({
  initialSource,
  onSourceConsumed,
  assets,
  budget,
  providers,
  api,
  onSaved,
  onError,
  onUpload,
  onRefresh,
}) {
  const [draft, setDraft] = useState(() => {
    const d = loadDraft();
    return {
      ids: [],
      title: "Collection 01 — production draft",
      pages: PACK_PAGES.slice(0, 8),
      fit: "Relaxed",
      market: "Unisex / international",
      sampleSize: "M",
      notes: "",
      garments: [],
      analysis: null,
      inventoryBeforeAnalysis: null,
      ...d,
    };
  });
  const [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const selected = draft.ids
    .map((id) => assets.find((a) => a.id === id))
    .filter(Boolean);
  const missing = selected.length !== draft.ids.length;
  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const addSource = (a) => setDraft((d) => addPackSource(d, a, uid()));
  useEffect(() => {
    if (initialSource) {
      if (!draft.ids.includes(initialSource.id) && draft.ids.length >= 4)
        onError(
          "This draft already has four source views. Remove one, then choose the new image from the workspace.",
        );
      else addSource(initialSource);
      onSourceConsumed();
    }
  }, [initialSource?.id]);
  useEffect(() => {
    try {
      studioStorage.setItem("bloom-techpack-draft-v2", JSON.stringify(draft));
    } catch {}
  }, [draft]);
  const run = async (name, work) => {
    setBusy(name);
    setError("");
    try {
      await work();
    } catch (e) {
      onError(e.message);
      setError(e.message);
    } finally {
      await onRefresh();
      setBusy("");
    }
  };
  const { ids, analysis: proposal, inventoryBeforeAnalysis, ...config } = draft;
  const analysis = proposal && inventoryForSources(proposal, ids);
  const input = { ...config, assetIds: ids };
  const valid =
    selected.length > 0 &&
    !missing &&
    draft.title.trim() &&
    draft.pages.length > 0 &&
    draft.garments.every((g) => g.name.trim() && draft.ids.includes(g.assetId));
  const cost = packTextReservation(selected.length);
  const aiUnavailable = !providers?.claude
    ? "Claude is not connected in this studio."
    : !affordable(budget, cost)
      ? "Your studio allowance cannot cover this AI action."
      : "";
  const move = (i, delta) => {
    const pages = [...draft.pages];
    [pages[i], pages[i + delta]] = [pages[i + delta], pages[i]];
    update({ pages });
  };
  return (
    <div className="tp-builder">
      <Card className="panel gap-0 p-6">
        <h2>1. Sources and garment review</h2>
        <p className="muted">
          Choose up to four Mockup, CAD or uploaded views. Nothing is generated
          automatically.
        </p>
        <StudioButton
          className="secondary"
          disabled={!!busy || draft.ids.length >= 4}
          onClick={onUpload}
        >
          <Upload size={15} /> Upload a source
        </StudioButton>
        <div className="tp-sources">
          {selected.map((a) => (
            <figure key={a.id}>
              <img src={a.url} alt={a.title} />
              <figcaption>{a.title}</figcaption>
              <StudioButton
                className="text-button"
                disabled={!!busy}
                onClick={() => setDraft((d) => removePackSource(d, a.id))}
              >
                Remove source
              </StudioButton>
            </figure>
          ))}
        </div>
        {missing && (
          <p role="alert">
            A selected source was removed.{" "}
            <StudioButton
              className="text-button"
              onClick={() =>
                setDraft((d) =>
                  d.ids
                    .filter((id) => !selected.some((a) => a.id === id))
                    .reduce((next, id) => removePackSource(next, id), d),
                )
              }
            >
              Clear missing sources
            </StudioButton>
          </p>
        )}
        <label>
          Add a workspace view
          <select
            value=""
            disabled={!!busy || draft.ids.length >= 4}
            onChange={(e) => {
              const a = assets.find((a) => a.id === e.target.value);
              if (a) addSource(a);
            }}
          >
            <option value="">Select an image…</option>
            {assets
              .filter((a) => !draft.ids.includes(a.id))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
          </select>
        </label>
        <StudioButton
          className="secondary full"
          aria-describedby={
            aiUnavailable ? "tp-analysis-unavailable" : undefined
          }
          disabled={
            !!busy ||
            !providers?.claude ||
            !selected.length ||
            missing ||
            !affordable(budget, cost)
          }
          onClick={() =>
            run("analysis", async () => {
              const result = await api("/techpacks/analyze", {
                method: "POST",
                body: { assetIds: draft.ids },
              });
              update({ analysis: result.garments });
            })
          }
        >
          {busy === "analysis" ? (
            <LoaderCircle className="spin" size={15} />
          ) : (
            <Sparkles size={15} />
          )}{" "}
          Analyze garments ·{" "}
          {providers?.claude ? `reserve ${money(cost)}` : "unavailable"}
        </StudioButton>
        {aiUnavailable && (
          <p id="tp-analysis-unavailable" className="info-note" role="status">
            {aiUnavailable} Review the garment inventory manually, then choose
            Start editable pack · free.
          </p>
        )}
        {analysis && (
          <aside className="tp-item">
            <h3>Review analysis proposal</h3>
            <p>
              Your reviewed inventory is unchanged. Use this proposal only if
              you want to replace it.
            </p>
            {analysis.some((g) => !draft.ids.includes(g.assetId)) && (
              <p className="info-note">
                This proposal includes a view no longer selected. Restore that
                view to use it, or analyze the current views for a new proposal.
              </p>
            )}
            <Inventory
              label="Proposed garment inventory"
              garments={analysis}
              sources={selected}
              onChange={(garments) => update({ analysis: garments })}
            />
            <div className="inline-actions">
              <StudioButton
                className="secondary"
                disabled={
                  !!busy ||
                  analysis.some(
                    (g) => !draft.ids.includes(g.assetId) || !g.name.trim(),
                  )
                }
                onClick={() =>
                  update({
                    inventoryBeforeAnalysis: draft.garments,
                    garments: analysis,
                    analysis: null,
                  })
                }
              >
                Replace inventory with this proposal
              </StudioButton>
              <StudioButton
                className="text-button"
                disabled={!!busy}
                onClick={() => update({ analysis: null })}
              >
                Keep current inventory
              </StudioButton>
            </div>
          </aside>
        )}
        {inventoryBeforeAnalysis && (
          <StudioButton
            className="text-button"
            disabled={!!busy || !!analysis}
            onClick={() => setDraft(recoverPackInventory)}
          >
            Review previous inventory
          </StudioButton>
        )}
        <fieldset disabled={!!busy}>
          {draft.garments.some((g) => !draft.ids.includes(g.assetId)) && (
            <p className="info-note">
              Garment notes are retained after a source is removed. Choose a new
              primary view for each unassigned garment, or add its original view
              back.
            </p>
          )}
          <Inventory
            garments={draft.garments}
            sources={selected}
            onChange={(garments) => update({ garments })}
          />
        </fieldset>
      </Card>
      <Card className="panel gap-0 p-6">
        <h2>2. Build your document</h2>
        <fieldset disabled={!!busy}>
          <label>
            Pack name
            <StudioInput
              maxLength={100}
              value={draft.title}
              onValueChange={(nextValue) => update({ title: nextValue })}
            />
          </label>
          <h3 className="subheading">Section order</h3>
          <div className="page-checks">
            {[
              ...draft.pages,
              ...PACK_PAGES.filter((p) => !draft.pages.includes(p)),
            ].map((p, i) => (
              <div key={p}>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.pages.includes(p)}
                    onChange={() =>
                      update({
                        pages: draft.pages.includes(p)
                          ? draft.pages.filter((v) => v !== p)
                          : [...draft.pages, p],
                      })
                    }
                  />
                  {p}
                </label>
                {draft.pages.includes(p) && (
                  <div className="inline-actions">
                    <StudioButton
                      className="icon-button"
                      disabled={i === 0}
                      aria-label={`Move ${p} up`}
                      onClick={() => move(i, -1)}
                    >
                      ↑
                    </StudioButton>
                    <StudioButton
                      className="icon-button"
                      disabled={i === draft.pages.length - 1}
                      aria-label={`Move ${p} down`}
                      onClick={() => move(i, 1)}
                    >
                      ↓
                    </StudioButton>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="select-grid">
            <label>
              Fit
              <select
                value={draft.fit}
                onChange={(e) => update({ fit: e.target.value })}
              >
                {["Relaxed", "Regular", "Oversized", "Fitted"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Sample size
              <StudioInput
                maxLength={20}
                value={draft.sampleSize}
                onValueChange={(nextValue) => update({ sampleSize: nextValue })}
              />
            </label>
          </div>
          <label>
            Market
            <StudioInput
              maxLength={100}
              value={draft.market}
              onValueChange={(nextValue) => update({ market: nextValue })}
            />
          </label>
          <label>
            Factory notes
            <StudioTextarea
              rows={5}
              maxLength={2000}
              value={draft.notes}
              onValueChange={(nextValue) => update({ notes: nextValue })}
            />
          </label>
        </fieldset>
        <p className="info-note">
          Start a free editable document, or ask Claude to draft the selected
          sections. Illustrations are separate, individually priced actions
          inside the pack. Physical measurements and material properties remain
          TBD until verified.
        </p>
        <StudioButton
          className="primary full"
          disabled={!!busy || !valid}
          onClick={() =>
            run("local", async () =>
              onSaved(
                await api("/techpacks/local", { method: "POST", body: input }),
              ),
            )
          }
        >
          <FileText size={16} />
          {busy === "local" ? "Creating…" : "Start editable pack · free"}
        </StudioButton>
        {error && (
          <p className="form-status error" role="alert">
            {error}
            <br />
            Your selections are kept. You can also start a free editable pack.
          </p>
        )}
        <StudioButton
          className="secondary full"
          aria-describedby={aiUnavailable ? "tp-draft-unavailable" : undefined}
          disabled={
            !!busy || !providers?.claude || !valid || !affordable(budget, cost)
          }
          onClick={() =>
            run("draft", async () =>
              onSaved(await api("/techpacks", { method: "POST", body: input })),
            )
          }
        >
          {busy === "draft" ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Sparkles size={16} />
          )}{" "}
          Draft with Claude ·{" "}
          {providers?.claude ? `reserve ${money(cost)}` : "unavailable"}
        </StudioButton>
        {aiUnavailable && (
          <p id="tp-draft-unavailable" className="info-note" role="status">
            {aiUnavailable} Start editable pack · free is available above; no AI
            generation is needed.
          </p>
        )}
        {busy && (
          <p role="status">
            {busy === "analysis"
              ? "Analyzing sources; review the inventory before drafting."
              : busy === "draft"
                ? "Drafting sections. Do not resubmit an uncertain request."
                : "Saving your document…"}
          </p>
        )}
      </Card>
    </div>
  );
}

function SpecTable({ table, onChange, title }) {
  const cell = (i, j, value) =>
    onChange({
      ...table,
      rows: table.rows.map((r, n) =>
        n === i ? r.map((c, k) => (k === j ? value : c)) : r,
      ),
    });
  return (
    <>
      <div className="tp-table-scroll">
        <table className="tp-spec-table">
          <thead>
            <tr>
              {table.columns.map((c, j) => (
                <th key={j}>
                  <span className="print-only">{c}</span>
                  <StudioInput
                    className="no-print"
                    aria-label={`${title} column ${j + 1}`}
                    value={c}
                    maxLength={80}
                    onValueChange={(nextValue) =>
                      onChange({
                        ...table,
                        columns: table.columns.map((v, k) =>
                          k === j ? nextValue : v,
                        ),
                      })
                    }
                  />
                  <StudioButton
                    className="text-button no-print"
                    aria-label={`Remove ${title} column ${j + 1}`}
                    disabled={table.columns.length <= 1}
                    onClick={() =>
                      onChange({
                        columns: table.columns.filter((_, k) => k !== j),
                        rows: table.rows.map((r) =>
                          r.filter((_, k) => k !== j),
                        ),
                      })
                    }
                  >
                    Remove
                  </StudioButton>
                </th>
              ))}
              <th className="no-print">Rows</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>
                    <span className="print-only">{c}</span>
                    <StudioInput
                      className="no-print"
                      maxLength={300}
                      aria-label={`${title} row ${i + 1} ${table.columns[j]}`}
                      value={c}
                      onValueChange={(nextValue) => cell(i, j, nextValue)}
                    />
                  </td>
                ))}
                <td className="no-print">
                  <StudioButton
                    className="icon-button"
                    aria-label={`Remove ${title} row ${i + 1}`}
                    onClick={() =>
                      onChange({
                        ...table,
                        rows: table.rows.filter((_, n) => n !== i),
                      })
                    }
                  >
                    <X size={14} />
                  </StudioButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="inline-actions no-print">
        <StudioButton
          className="secondary"
          disabled={table.rows.length >= 30}
          onClick={() =>
            onChange({
              ...table,
              rows: [...table.rows, table.columns.map(() => "")],
            })
          }
        >
          Add row
        </StudioButton>
        <StudioButton
          className="secondary"
          disabled={table.columns.length >= 8}
          onClick={() =>
            onChange({
              columns: [...table.columns, `Column ${table.columns.length + 1}`],
              rows: table.rows.map((r) => [...r, ""]),
            })
          }
        >
          Add column
        </StudioButton>
        <StudioButton
          className="secondary"
          onClick={() =>
            download(
              csvTable(table),
              "text/csv;charset=utf-8",
              `${title.replace(/[^a-z0-9]/gi, "-")}.csv`,
            )
          }
        >
          <Download size={14} /> CSV
        </StudioButton>
      </div>
    </>
  );
}

function editable(doc) {
  return {
    expectedVersion: doc.version,
    title: doc.title,
    summary: doc.summary,
    config: {
      fit: doc.config?.fit || "",
      market: doc.config?.market || "",
      sampleSize: doc.config?.sampleSize || "",
      notes: doc.config?.notes || "",
    },
    garments: doc.garments,
    sections: doc.sections.map((s) => ({
      ...s,
      images: s.images.map(({ assetId, caption }) => ({ assetId, caption })),
    })),
  };
}
export function TechPackDocument({
  pack,
  latestPack,
  assets,
  jobs,
  budget,
  providers,
  profile,
  api,
  onSaved,
  onClose,
  onShare,
  onError,
  onRefresh,
}) {
  const [doc, setDoc] = useState(() => packDocument(pack)),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(""),
    [status, setStatus] = useState("");
  const [newSection, setNewSection] = useState("Sketch"),
    [visualSource, setVisualSource] = useState(pack.assetId),
    [resolution, setResolution] = useState("1K"),
    [visualBrief, setVisualBrief] = useState("");
  const [question, setQuestion] = useState(""),
    [assistantSection, setAssistantSection] = useState(doc.sections[0]?.id),
    [advice, setAdvice] = useState(null);
  const cost = imageReservation({ referenceId: visualSource, resolution });
  const changed = latestPack && (latestPack.version || 0) > doc.version;
  useEffect(() => {
    const beforeUnload = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);
  useEffect(() => {
    const escape = (e) => {
      if (e.key === "Escape" && e.target.closest?.(".tp-document")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (
          !busy &&
          (!dirty || window.confirm("Close without saving your pack changes?"))
        )
          onClose();
      }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [dirty, busy, onClose]);
  useEffect(() => {
    if (changed && !dirty && !busy) setDoc(packDocument(latestPack));
  }, [latestPack, dirty, busy, doc.version]);
  useEffect(() => {
    if (!doc.sections.some((s) => s.id === assistantSection))
      setAssistantSection(doc.sections[0]?.id);
  }, [doc.sections, assistantSection]);
  const change = (fn) => {
    setDoc(fn);
    setDirty(true);
  };
  const sectionEdit = (id, patch) =>
    change((d) => ({
      ...d,
      sections: d.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  const run = async (name, fn) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      onError(e.message);
      setStatus(e.message);
    } finally {
      await onRefresh();
      setBusy("");
    }
  };
  const persist = async () => {
    if (!dirty) return doc;
    const saved = await api(`/techpacks/${doc.id}`, {
      method: "PATCH",
      body: editable(doc),
    });
    setDoc(saved);
    setDirty(false);
    await onSaved(saved);
    return saved;
  };
  const move = (i, delta) =>
    change((d) => {
      const sections = [...d.sections];
      [sections[i], sections[i + delta]] = [sections[i + delta], sections[i]];
      return { ...d, sections };
    });
  const relatedJobs = jobs.filter((j) => j.techpack?.packId === doc.id);
  const pending = (sid) =>
    relatedJobs.some(
      (j) =>
        j.techpack.sectionId === sid &&
        ["queued", "running"].includes(j.status),
    );
  const currentSource = assets.some((a) => a.id === visualSource);
  return (
    <div
      className="modal-backdrop pack-backdrop"
      onClick={() => {
        if (
          !busy &&
          (!dirty || window.confirm("Close without saving your pack changes?"))
        )
          onClose();
      }}
    >
      <section
        className="modal pack-modal tp-document"
        role="dialog"
        aria-modal="true"
        aria-label="Tech pack draft"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-heading no-print">
          <h2>
            Production draft · v{doc.version}
            {dirty ? " · unsaved" : ""}
          </h2>
          <div className="inline-actions">
            {onShare && (
              <StudioButton
                className="secondary"
                disabled={!!busy || dirty || changed}
                onClick={onShare}
              >
                Share snapshot
              </StudioButton>
            )}
            <StudioButton
              className="secondary"
              disabled={!!busy || !dirty}
              onClick={() =>
                run("save", async () => {
                  await persist();
                  setStatus("Changes saved.");
                })
              }
            >
              <Save size={15} /> Save changes
            </StudioButton>
            <StudioButton
              className="secondary"
              onClick={() =>
                download(
                  JSON.stringify(doc, null, 2),
                  "application/json",
                  "bloom-techpack.json",
                )
              }
            >
              <Download size={15} /> JSON
            </StudioButton>
            <StudioButton className="primary" onClick={() => window.print()}>
              <FileText size={15} /> Print / PDF
            </StudioButton>
            <StudioButton
              className="icon-button"
              aria-label="Close tech pack"
              disabled={!!busy}
              onClick={() => {
                if (
                  !dirty ||
                  window.confirm("Close without saving your pack changes?")
                )
                  onClose();
              }}
            >
              <X size={18} />
            </StudioButton>
          </div>
        </div>
        {changed && dirty && (
          <p className="info-note no-print">
            A newer saved version is available. Export your edits before
            reloading if needed.{" "}
            <StudioButton
              className="text-button"
              disabled={!!busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Discard local edits and reload the saved pack?",
                  )
                ) {
                  setDoc(packDocument(latestPack));
                  setDirty(false);
                }
              }}
            >
              Reload saved pack
            </StudioButton>
          </p>
        )}
        {status && (
          <p className="info-note no-print" role="status">
            {status}
          </p>
        )}
        <fieldset disabled={!!busy} className="tp-fields">
          <div className="print-pack">
            <p className="eyebrow">
              BLOOM / {profile.brand} / PRODUCTION DRAFT /{" "}
              {new Date(doc.createdAt).toLocaleDateString()}
            </p>
            <h1 className="print-only">{doc.title}</h1>
            <label className="no-print">
              Document title
              <StudioInput
                maxLength={100}
                value={doc.title}
                onValueChange={(nextValue) =>
                  change((d) => ({ ...d, title: nextValue }))
                }
              />
            </label>
            <p className="draft-warning">
              DRAFT · All specifications and AI illustrations require
              verification against a physical sample.
            </p>
            <div className="tp-sources">
              {doc.sources
                .filter((a) => a.url)
                .map((a) => (
                  <figure key={a.id}>
                    <img src={a.url} alt={a.title} />
                    <figcaption>{a.title}</figcaption>
                  </figure>
                ))}
            </div>
            <p className="print-only">{doc.summary}</p>
            <label className="no-print">
              Summary
              <StudioTextarea
                rows={3}
                maxLength={3000}
                value={doc.summary}
                onValueChange={(nextValue) =>
                  change((d) => ({ ...d, summary: nextValue }))
                }
              />
            </label>
            <div className="no-print">
              <div className="select-grid">
                {["fit", "market", "sampleSize"].map((key) => (
                  <label key={key}>
                    {key === "sampleSize"
                      ? "Sample size"
                      : key === "fit"
                        ? "Fit"
                        : "Market"}
                    <StudioInput
                      maxLength={key === "sampleSize" ? 20 : 100}
                      value={doc.config?.[key] || ""}
                      onValueChange={(nextValue) =>
                        change((d) => ({
                          ...d,
                          config: { ...d.config, [key]: nextValue },
                        }))
                      }
                    />
                  </label>
                ))}
              </div>
              <label>
                Factory notes
                <StudioTextarea
                  rows={3}
                  maxLength={2000}
                  value={doc.config?.notes || ""}
                  onValueChange={(nextValue) =>
                    change((d) => ({
                      ...d,
                      config: { ...d.config, notes: nextValue },
                    }))
                  }
                />
              </label>
            </div>
            <div className="print-only tp-notes">
              <p>
                Fit: {doc.config?.fit || "TBD"} · Sample size:{" "}
                {doc.config?.sampleSize || "TBD"} · Market:{" "}
                {doc.config?.market || "TBD"}
              </p>
              <h3>Factory notes</h3>
              <p>{doc.config?.notes || "TBD"}</p>
            </div>
            <details className="tp-inventory-editor no-print">
              <summary>
                Review or edit garment inventory ({doc.garments.length})
              </summary>
              <Inventory
                garments={doc.garments}
                sources={doc.sources}
                onChange={(garments) =>
                  change((d) => ({
                    ...d,
                    garments,
                    sections: d.sections.map((s) => ({
                      ...s,
                      garmentId: garments.some((g) => g.id === s.garmentId)
                        ? s.garmentId
                        : "",
                    })),
                  }))
                }
              />
            </details>
            {doc.garments.length > 0 && (
              <section className="tp-inventory-print print-only">
                <h2>Garment inventory</h2>
                {doc.garments.map((g) => (
                  <div key={g.id}>
                    <h3>
                      {g.name} · {g.category}
                    </h3>
                    <p>{g.construction}</p>
                    <p>{g.fabric}</p>
                    <p>{g.notes}</p>
                  </div>
                ))}
              </section>
            )}
            <div className="tp-visual-settings no-print">
              <h3>Illustration setup</h3>
              <p className="muted">
                Save document edits before requesting an illustration. Generate
                one image only when requested. A failed or uncertain request
                keeps its reservation; it is never automatically retried.
              </p>
              <div className="select-grid">
                <label>
                  Source for next illustration
                  <select
                    value={visualSource}
                    onChange={(e) => setVisualSource(e.target.value)}
                  >
                    {doc.sources.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Illustration resolution
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                  >
                    <option>1K</option>
                    <option>2K</option>
                  </select>
                </label>
              </div>
              <label>
                Illustration direction (optional)
                <StudioTextarea
                  rows={2}
                  maxLength={1000}
                  value={visualBrief}
                  onValueChange={(nextValue) => setVisualBrief(nextValue)}
                  placeholder="For example: navy, ivory and olive colorways; show the original pocket shape."
                />
              </label>
              {!currentSource && (
                <p>
                  The source was archived. Attach an existing image below, or
                  create a new pack from an active source to generate
                  illustrations.
                </p>
              )}
            </div>
            {doc.sections.map((s, i) => (
              <section className="pack-section tp-section" key={s.id}>
                <p className="eyebrow">
                  SECTION {String(i + 1).padStart(2, "0")}
                  {s.garmentId
                    ? ` · ${doc.garments.find((g) => g.id === s.garmentId)?.name || ""}`
                    : ""}
                </p>
                <h2>{s.title}</h2>
                <div className="tp-controls inline-actions no-print">
                  <StudioButton
                    className="icon-button"
                    aria-label={`Move section ${i + 1} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    ↑
                  </StudioButton>
                  <StudioButton
                    className="icon-button"
                    aria-label={`Move section ${i + 1} down`}
                    disabled={i === doc.sections.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    ↓
                  </StudioButton>
                  <StudioButton
                    className="text-button"
                    disabled={doc.sections.length === 1 || pending(s.id)}
                    onClick={() =>
                      change((d) => ({
                        ...d,
                        sections: d.sections.filter((v) => v.id !== s.id),
                      }))
                    }
                  >
                    Remove section
                  </StudioButton>
                  <label>
                    Applies to
                    <select
                      value={s.garmentId}
                      onChange={(e) =>
                        sectionEdit(s.id, { garmentId: e.target.value })
                      }
                    >
                      <option value="">All garments</option>
                      {doc.garments.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="print-only tp-notes">{s.content}</div>
                <label className="no-print">
                  Section notes
                  <StudioTextarea
                    rows={4}
                    maxLength={5000}
                    value={s.content}
                    onValueChange={(nextValue) =>
                      sectionEdit(s.id, { content: nextValue })
                    }
                  />
                </label>
                {s.table ? (
                  <SpecTable
                    title={s.title}
                    table={s.table}
                    onChange={(table) => sectionEdit(s.id, { table })}
                  />
                ) : (
                  <StudioButton
                    className="secondary no-print"
                    onClick={() =>
                      sectionEdit(s.id, {
                        table: defaultTable(s.title) || {
                          columns: ["Item", "Specification", "Status"],
                          rows: [["", "TBD", "PROPOSED / VERIFY"]],
                        },
                      })
                    }
                  >
                    Add specification table
                  </StudioButton>
                )}
                <div className="tp-images">
                  {s.images.map((img, n) => (
                    <figure key={`${img.assetId}-${n}`}>
                      <img
                        src={
                          img.url ||
                          assets.find((a) => a.id === img.assetId)?.url
                        }
                        alt={img.caption || s.title}
                      />
                      <figcaption className="print-only">
                        {img.caption}
                      </figcaption>
                      <label className="no-print">
                        Image caption
                        <StudioInput
                          maxLength={140}
                          value={img.caption}
                          onValueChange={(nextValue) =>
                            sectionEdit(s.id, {
                              images: s.images.map((v, j) =>
                                j === n ? { ...v, caption: nextValue } : v,
                              ),
                            })
                          }
                        />
                      </label>
                      <StudioButton
                        className="text-button no-print"
                        onClick={() =>
                          sectionEdit(s.id, {
                            images: s.images.filter((_, j) => j !== n),
                          })
                        }
                      >
                        Remove image
                      </StudioButton>
                    </figure>
                  ))}
                </div>
                <div className="tp-controls no-print">
                  <label>
                    Attach a workspace image (free)
                    <select
                      value=""
                      disabled={s.images.length >= 4 || pending(s.id)}
                      onChange={(e) => {
                        const a = assets.find((a) => a.id === e.target.value);
                        if (a)
                          sectionEdit(s.id, {
                            images: [
                              ...s.images,
                              {
                                assetId: a.id,
                                url: a.url,
                                caption: a.title.slice(0, 140),
                              },
                            ],
                          });
                      }}
                    >
                      <option value="">Choose image…</option>
                      {assets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {PACK_VISUALS[s.title] && (
                    <StudioButton
                      className="secondary"
                      disabled={
                        !!busy ||
                        !providers?.fal ||
                        dirty ||
                        changed ||
                        pending(s.id) ||
                        !currentSource ||
                        s.images.length >= 4 ||
                        !affordable(budget, cost, "fal")
                      }
                      onClick={() =>
                        run("illustration", async () => {
                          const saved = doc;
                          await api("/generate", {
                            method: "POST",
                            body: {
                              mode: PACK_VISUALS[s.title].mode,
                              referenceId: visualSource,
                              prompt: `${s.title}. ${visualBrief || s.content.slice(0, 1000)}. Reviewed garment details: ${JSON.stringify(saved.garments).slice(0, 1000)}`,
                              aspect: "square",
                              resolution,
                              count: 1,
                              style:
                                "Technical production draft; reference-guided interpretation",
                              techpack: { packId: saved.id, sectionId: s.id },
                            },
                          });
                          setStatus(
                            "Illustration queued. It will appear in this saved section when complete. No automatic retry.",
                          );
                        })
                      }
                    >
                      <Sparkles size={15} />
                      {pending(s.id)
                        ? "Illustration running…"
                        : `Generate ${s.title.toLowerCase()} · reserve ${money(cost)}`}
                    </StudioButton>
                  )}
                </div>
              </section>
            ))}
          </div>
        </fieldset>
        <fieldset className="tp-footer no-print" disabled={!!busy}>
          <div className="inline-actions">
            <label>
              New section
              <select
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
              >
                {PACK_PAGES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <StudioButton
              className="secondary"
              disabled={doc.sections.length >= 24}
              onClick={() =>
                change((d) => ({
                  ...d,
                  sections: [
                    ...d.sections,
                    {
                      id: uid(),
                      title: newSection,
                      content: "TBD — verify with sample.",
                      images: [],
                      garmentId: "",
                      table: defaultTable(newSection),
                    },
                  ],
                }))
              }
            >
              <Plus size={15} /> Add section
            </StudioButton>
          </div>
          {relatedJobs.slice(0, 4).map((j) => (
            <p className="info-note" key={j.id}>
              {j.status}: {j.error || `${j.mode} illustration`}
            </p>
          ))}
          <h3>Ask about this pack</h3>
          <p className="muted">
            The assistant reads the saved pack, reviewed inventory and chosen
            section. It proposes notes; nothing is applied automatically. Save
            document edits before asking.
          </p>
          <label>
            Section
            <select
              value={assistantSection}
              onChange={(e) => setAssistantSection(e.target.value)}
            >
              {doc.sections.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {s.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Your question
            <StudioTextarea
              rows={3}
              maxLength={1500}
              value={question}
              onValueChange={(nextValue) => setQuestion(nextValue)}
              placeholder="What construction details should I confirm with the sample maker?"
            />
          </label>
          <StudioButton
            className="secondary"
            disabled={
              question.trim().length < 3 ||
              !providers?.claude ||
              dirty ||
              changed ||
              !affordable(budget, RESERVATIONS.assistant)
            }
            onClick={() =>
              run("assistant", async () => {
                const saved = doc;
                setAdvice(null);
                const reply = await api(`/techpacks/${saved.id}/assistant`, {
                  method: "POST",
                  body: { prompt: question, sectionId: assistantSection },
                });
                setAdvice({ ...reply, sectionId: assistantSection });
              })
            }
          >
            <Sparkles size={15} /> Ask Claude · reserve{" "}
            {money(RESERVATIONS.assistant)}
          </StudioButton>
          {advice && (
            <div className="tp-advice">
              <p>{advice.answer}</p>
              {advice.suggestedContent && (
                <>
                  <h4>Proposed replacement notes</h4>
                  <p>{advice.suggestedContent}</p>
                  <StudioButton
                    className="secondary"
                    disabled={
                      !doc.sections.some((s) => s.id === advice.sectionId)
                    }
                    onClick={() => {
                      sectionEdit(advice.sectionId, {
                        content: advice.suggestedContent,
                      });
                      setStatus(
                        "Proposed notes applied locally. Save changes to keep them.",
                      );
                    }}
                  >
                    Apply proposed notes (unsaved)
                  </StudioButton>
                </>
              )}
            </div>
          )}
        </fieldset>
      </section>
    </div>
  );
}
