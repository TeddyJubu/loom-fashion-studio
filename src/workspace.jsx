import { confirmAction, StudioModal } from "./studio-dialogs";
import {
  StudioSelect,
  StudioCheckbox,
  StudioDisclosure,
} from "./studio-controls";
import { Card } from "./components/ui/card";
import { Button as StudioButton } from "@ui-sdk/react/button";
import { Textarea as StudioTextarea } from "@ui-sdk/react/textarea";
import { Input as StudioInput } from "@ui-sdk/react/input";
import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  Download,
  Heart,
  Plus,
  X,
  Share2,
  ArrowUp,
  ArrowDown,
  Check,
  LoaderCircle,
  Trash2,
  Lock,
  BookOpen,
} from "lucide-react";
import { LIBRARY_CATEGORIES } from "../library.js";
import { getPrivacy, savePrivacy } from "./storage.js";
import { ProviderBudgets } from "./provider-budgets.jsx";

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const date = (value) => new Date(value).toLocaleDateString();
const imageCount = (count) => `${count} image${count === 1 ? "" : "s"}`;
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function download(url, name) {
  const response = await fetch(`/api${url}`);
  if (!response.ok)
    throw new Error((await response.json()).error || "Download failed.");
  saveBlob(await response.blob(), name);
}
const saveJSON = (value, name) =>
  saveBlob(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
    name,
  );
function useAction() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(null);
  async function run(fn, success) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await fn();
      if (success) setMessage({ text: success });
      return result;
    } catch (error) {
      setMessage({ error: true, text: error.message });
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, run };
}
function Status({ task }) {
  return (
    task.message && (
      <p
        className={task.message.error ? "form-status error" : "form-status"}
        role="status"
      >
        {task.message.text}
      </p>
    )
  );
}
function Intro({ title, description, children }) {
  return (
    <div className="page-intro">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
const post = (api, url, body) => api(url, { method: "POST", body });

export function LibraryPage({ api, onUse, onSaved }) {
  const [data, setData] = useState({ items: [], owned: [], favorites: [] }),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState("all"),
    [shelf, setShelf] = useState("all"),
    [downloadFormat, setDownloadFormat] = useState("png");
  const task = useAction();
  const load = async () => setData(await api("/library"));
  useEffect(() => {
    task.run(load);
  }, []);
  const items = data.items.filter(
    (i) =>
      (category === "all" || i.category === category) &&
      i.title.toLowerCase().includes(query.toLowerCase()) &&
      (shelf === "all" ||
        (shelf === "favorites" ? data.favorites : data.owned).includes(i.id)),
  );
  return (
    <>
      <Intro
        title="A starting point, not a blank page."
        description="Full-body model photos, original vector references and brush shape sources. No AI call needed."
      >
        <a href="https://www.pexels.com/" target="_blank" rel="noreferrer">
          Photos provided by Pexels
        </a>
      </Intro>
      <div className="filter-bar workspace-filters">
        <label className="search-field">
          <Search aria-hidden="true" size={16} />
          <StudioInput
            aria-label="Search library"
            placeholder="Search the library"
            value={query}
            onValueChange={(nextValue) => setQuery(nextValue)}
          />
        </label>
        <StudioSelect
          aria-label="Library shelf"
          value={shelf}
          onValueChange={(nextValue) => setShelf(nextValue)}
        >
          <option value="all">All resources</option>
          <option value="favorites">Favorites</option>
          <option value="owned">My resources</option>
        </StudioSelect>
        {category !== "brushes" && (
          <StudioSelect
            aria-label="Image download format"
            value={downloadFormat}
            onValueChange={(nextValue) => setDownloadFormat(nextValue)}
          >
            <option value="png">PNG images</option>
            <option value="svg">SVG vectors</option>
          </StudioSelect>
        )}
      </div>
      <div className="mode-tabs compact-tabs">
        <StudioButton
          className={category === "all" ? "active" : ""}
          onClick={() => setCategory("all")}
        >
          All
        </StudioButton>
        {Object.entries(LIBRARY_CATEGORIES).map(([id, title]) => (
          <StudioButton
            key={id}
            className={category === id ? "active" : ""}
            onClick={() => setCategory(id)}
          >
            {title}
          </StudioButton>
        ))}
      </div>
      <Status task={task} />
      <div className="resource-grid">
        {items.map((i) => (
          <Card className="resource-card gap-0 p-0" key={i.id}>
            <div className="resource-preview">
              <img
                src={`/api/library/${i.id}/image`}
                alt={i.alt || i.title}
                loading="lazy"
              />
              <StudioButton
                className="icon-button resource-favorite"
                aria-label={`${data.favorites.includes(i.id) ? "Unfavorite" : "Favorite"} ${i.title}`}
                disabled={task.busy}
                onClick={() =>
                  task.run(async () => {
                    await post(api, "/library/favorites", {
                      id: i.id,
                      favorite: !data.favorites.includes(i.id),
                    });
                    await load();
                  })
                }
              >
                <Heart
                  aria-hidden="true"
                  size={17}
                  fill={data.favorites.includes(i.id) ? "currentColor" : "none"}
                />
              </StudioButton>
            </div>
            <div className="resource-info">
              <small>
                {LIBRARY_CATEGORIES[i.category]} · {i.format}
              </small>
              <h3>{i.title}</h3>
              <p>{i.description}</p>
              {i.photographer && (
                <p className="resource-credit">
                  Photo by{" "}
                  <a href={i.photographerUrl} target="_blank" rel="noreferrer">
                    {i.photographer}
                  </a>{" "}
                  on{" "}
                  <a href={i.sourceUrl} target="_blank" rel="noreferrer">
                    Pexels
                  </a>
                  {" · "}
                  <a href={i.licenseUrl} target="_blank" rel="noreferrer">
                    Pexels License
                  </a>
                </p>
              )}
              <div className="inline-actions">
                <StudioButton
                  className="primary"
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async () => {
                      const a = await post(api, `/library/${i.id}/use`, {});
                      await onUse(a, i);
                    })
                  }
                >
                  Use reference
                </StudioButton>
                <StudioButton
                  className="secondary"
                  disabled={task.busy}
                  onClick={() =>
                    task.run(async () => {
                      await post(api, `/library/${i.id}/acquire`, {});
                      await download(
                        `/library/${i.id}/download?format=${downloadFormat}`,
                        i.file ||
                          `${i.id}.${i.category === "brushes" ? "zip" : downloadFormat}`,
                      );
                      await load();
                      await onSaved();
                    })
                  }
                >
                  <Download aria-hidden="true" size={15} />{" "}
                  {data.owned.includes(i.id) ? "Download again" : "Get free"}
                </StudioButton>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {!items.length && !task.busy && (
        <div className="empty-state">
          <BookOpen aria-hidden="true" />
          <h2>No matching resources.</h2>
          <p>Try another search or shelf.</p>
          <StudioButton
            className="secondary"
            onClick={() => {
              setQuery("");
              setCategory("all");
              setShelf("all");
            }}
          >
            Clear filters
          </StudioButton>
        </div>
      )}
      <p className="info-note">
        All sample artwork is CC0. Illustrations are not photographs or
        production CAD. Brush downloads contain PNG shape sources, not native
        Procreate brushsets.
      </p>
    </>
  );
}

export function ShareDialog({ target, api, onClose, onRefresh }) {
  const [link, setLink] = useState(""),
    task = useAction();

  return (
    <StudioModal
      label="Share a read-only copy"
      className="modal small-modal"
      onClose={onClose}
    >
      <div className="modal-heading">
        <h2 id="share-heading">Share a read-only copy</h2>
        <StudioButton
          className="icon-button"
          aria-label="Close share dialog"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </StudioButton>
      </div>
      <p>
        Anyone with the link and access to this app can view the snapshot for
        seven days. You can revoke it in My work → Links. Factory brief and
        account details are excluded.
      </p>
      {link ? (
        <>
          <label className="stack-label">
            Share link
            <StudioInput
              aria-label="Share link"
              value={link}
              readOnly
              onFocus={(e) => e.target.select()}
            />
          </label>
          <StudioButton
            className="primary"
            onClick={() =>
              task.run(async () => {
                await navigator.clipboard.writeText(link);
              }, "Link copied.")
            }
          >
            Copy link
          </StudioButton>
        </>
      ) : (
        <StudioButton
          className="primary"
          disabled={task.busy}
          onClick={() =>
            task.run(async () => {
              const result = await post(api, "/shares", target);
              setLink(location.origin + result.path);
              await onRefresh();
            })
          }
        >
          {task.busy ? (
            <LoaderCircle aria-hidden="true" className="spin" />
          ) : (
            <Share2 aria-hidden="true" size={16} />
          )}{" "}
          Create link
        </StudioButton>
      )}
      <Status task={task} />
    </StudioModal>
  );
}

export function SharedView({ token, api }) {
  const [data, setData] = useState(null),
    task = useAction();
  useEffect(() => {
    task.run(async () =>
      setData(await api(`/shares/${encodeURIComponent(token)}`)),
    );
  }, [token]);
  return (
    <main className="shared-page">
      <a className="text-button" href="/#home">
        Bloom: open studio
      </a>
      <Status task={task} />
      {data && (
        <>
          <h1>{data.title}</h1>
          <p className="snapshot-meta">
            Read-only snapshot, expires {date(data.expiresAt)}
          </p>
          <p>{data.summary}</p>
          {data.type === "pack" && (
            <p className="info-note">
              Draft only. Verify every measurement, material and construction
              detail against a physical sample before manufacturing.
            </p>
          )}
          <div className="shared-images">
            {data.images.map((a) => (
              <figure key={a.id}>
                <img src={a.url} alt={a.title} />
                <figcaption>{a.title}</figcaption>
              </figure>
            ))}
          </div>
          {data.sections?.map((s, i) => (
            <Card className="panel gap-0 p-6" key={i}>
              <h2>{s.title}</h2>
              <p className="preserve-lines">{s.content}</p>
              {s.table && (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {s.table.columns.map((c, j) => (
                          <th key={j}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.table.rows.map((row, j) => (
                        <tr key={j}>
                          {row.map((v, k) => (
                            <td key={k}>{v}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {s.images.map(
                (a, j) =>
                  a.url && (
                    <figure key={j}>
                      <img
                        className="shared-section-image"
                        src={a.url}
                        alt={a.caption || s.title}
                      />
                      <figcaption>{a.caption}</figcaption>
                    </figure>
                  ),
              )}
            </Card>
          ))}
        </>
      )}
    </main>
  );
}

export function WorkspaceGallery({
  state,
  api,
  onRefresh,
  renderAsset,
  onUpload,
  uploadId,
  onCreate,
  onOpenPack,
  tab,
  setTab,
  query,
  onQueryChange,
  onShare,
}) {
  const [kind, setKind] = useState("all"),
    [collection, setCollection] = useState("all"),
    [favorites, setFavorites] = useState(false),
    [selecting, setSelecting] = useState(false),
    [selected, setSelected] = useState([]),
    [name, setName] = useState(""),
    [editing, setEditing] = useState(null);
  const task = useAction();
  useEffect(() => {
    if (!uploadId) return;
    setKind("all");
    setCollection("all");
    setFavorites(false);
    setSelected([]);
  }, [uploadId]);
  useEffect(() => setSelected([]), [kind, collection, favorites, tab, query]);
  useEffect(
    () =>
      setSelected((ids) =>
        ids.filter((id) => state.assets.some((a) => a.id === id)),
      ),
    [state.assets],
  );
  const images = state.assets.filter(
    (a) =>
      (tab !== "uploads" || a.mode === "upload") &&
      (tab !== "generations" || a.mode !== "upload") &&
      (kind === "all" ||
        a.mode === kind ||
        (kind === "avatar" && a.kind === "avatar")) &&
      (collection === "all" || a.collectionId === collection) &&
      (!favorites || a.favorite) &&
      `${a.title} ${a.prompt || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const collections = [...state.collections].sort(
    (a, b) => (a.position ?? 100000) - (b.position ?? 100000),
  );
  const matchingCollections = collections.filter((c) =>
    c.name.toLowerCase().includes(query.toLowerCase()),
  );
  const matchingPacks = state.packs.filter((p) =>
    p.title.toLowerCase().includes(query.toLowerCase()),
  );
  const bulk = (action, collectionId) =>
    task.run(async () => {
      if (
        action === "archive" &&
        !(await confirmAction(
          `Archive ${selected.length} selected images? Saved packs keep their images.`,
        ))
      )
        return;
      await post(api, "/assets/bulk", { ids: selected, action, collectionId });
      setSelected([]);
      await onRefresh();
    });
  const reorder = (index, offset) =>
    task.run(async () => {
      const list = collections.map((c) => c.id);
      [list[index], list[index + offset]] = [list[index + offset], list[index]];
      await post(api, "/collections/reorder", { ids: list });
      await onRefresh();
    });
  return (
    <>
      <Intro
        title="My work"
        description="Your images, collections and production drafts."
      >
        <div className="inline-actions">
          <StudioButton className="secondary" onClick={onUpload}>
            Upload
          </StudioButton>
          <StudioButton className="primary" onClick={onCreate}>
            <Plus aria-hidden="true" size={16} /> Create
          </StudioButton>
        </div>
      </Intro>
      <div className="workspace-filters">
        <label className="search-field">
          <Search aria-hidden="true" size={16} />
          <StudioInput
            aria-label="Search my work"
            placeholder="Search your work"
            value={query}
            onValueChange={(nextValue) => onQueryChange(nextValue)}
          />
        </label>
      </div>
      <div className="mode-tabs compact-tabs">
        {[
          ["all-assets", "All images"],
          ["generations", "Generations"],
          ["uploads", "Uploads"],
          ["collections", "Collections"],
          ["techpacks", "Tech packs"],
          ["shares", "Links"],
        ].map(([id, title]) => (
          <StudioButton
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => setTab(id)}
          >
            {title}
          </StudioButton>
        ))}
      </div>
      <Status task={task} />
      {tab === "collections" ? (
        <>
          <form
            className="inline-actions collection-form"
            onSubmit={(e) => {
              e.preventDefault();
              task.run(
                async () => {
                  if (editing)
                    await api(`/collections/${editing}`, {
                      method: "PATCH",
                      body: { name },
                    });
                  else await post(api, "/collections", { name });
                  setName("");
                  setEditing(null);
                  onQueryChange("");
                  await onRefresh();
                },
                editing ? "Collection renamed." : "Collection created.",
              );
            }}
          >
            <StudioInput
              aria-label="Collection name"
              placeholder="Collection name"
              maxLength={80}
              required
              value={name}
              onValueChange={(nextValue) => setName(nextValue)}
            />
            <StudioButton
              type="submit"
              className="primary"
              disabled={task.busy}
            >
              {editing ? "Save name" : "New collection"}
            </StudioButton>
            {editing && (
              <StudioButton
                className="secondary"
                type="button"
                onClick={() => {
                  setEditing(null);
                  setName("");
                }}
              >
                Cancel
              </StudioButton>
            )}
          </form>
          <div className="collection-grid">
            {matchingCollections.map((c) => (
              <Card className="panel collection-tile gap-0 p-6" key={c.id}>
                <StudioButton
                  className="collection-open"
                  onClick={() => {
                    setCollection(c.id);
                    onQueryChange("");
                    setTab("all-assets");
                  }}
                >
                  <h2>{c.name}</h2>
                  <p>
                    {imageCount(
                      state.assets.filter((a) => a.collectionId === c.id)
                        .length,
                    )}
                  </p>
                </StudioButton>
                <div className="inline-actions">
                  <StudioButton
                    className="secondary"
                    onClick={() => {
                      setEditing(c.id);
                      setName(c.name);
                    }}
                  >
                    Rename
                  </StudioButton>
                  <StudioButton
                    className="icon-button"
                    aria-label={`Share ${c.name}`}
                    onClick={() => onShare({ type: "collection", id: c.id })}
                  >
                    <Share2 aria-hidden="true" size={16} />
                  </StudioButton>
                  <StudioButton
                    className="icon-button"
                    disabled={collections.indexOf(c) === 0 || task.busy}
                    aria-label={`Move ${c.name} up`}
                    onClick={() => reorder(collections.indexOf(c), -1)}
                  >
                    <ArrowUp aria-hidden="true" size={16} />
                  </StudioButton>
                  <StudioButton
                    className="icon-button"
                    disabled={
                      collections.indexOf(c) === collections.length - 1 ||
                      task.busy
                    }
                    aria-label={`Move ${c.name} down`}
                    onClick={() => reorder(collections.indexOf(c), 1)}
                  >
                    <ArrowDown aria-hidden="true" size={16} />
                  </StudioButton>
                  <StudioButton
                    data-agent-confirm="Removes saved studio content"
                    className="icon-button"
                    aria-label={`Delete ${c.name}`}
                    disabled={task.busy}
                    onClick={() =>
                      task.run(async () => {
                        if (
                          !(await confirmAction(
                            "Delete this collection? Its images will remain in My work.",
                          ))
                        )
                          return;
                        await api(`/collections/${c.id}`, {
                          method: "DELETE",
                        });
                        if (collection === c.id) setCollection("all");
                        await onRefresh();
                      })
                    }
                  >
                    <Trash2 aria-hidden="true" size={16} />
                  </StudioButton>
                </div>
              </Card>
            ))}
            {!matchingCollections.length && (
              <div className="empty-state">
                <p>
                  {query
                    ? "No collections match this search."
                    : "No collections yet. Create one above."}
                </p>
                {query && (
                  <StudioButton
                    className="secondary"
                    onClick={() => onQueryChange("")}
                  >
                    Clear search
                  </StudioButton>
                )}
              </div>
            )}
          </div>
        </>
      ) : tab === "techpacks" ? (
        <div className="collection-grid">
          {matchingPacks.map((p) => (
            <Card className="panel gap-0 p-6" key={p.id}>
              <StudioButton
                className="collection-open"
                onClick={() => onOpenPack(p)}
              >
                <h2>{p.title}</h2>
                <p>
                  {p.sections.length} sections · {date(p.createdAt)}
                </p>
              </StudioButton>
              <StudioButton
                className="text-button"
                onClick={() => onShare({ type: "pack", id: p.id })}
              >
                <Share2 aria-hidden="true" size={15} /> Share snapshot
              </StudioButton>
            </Card>
          ))}
          {!matchingPacks.length && (
            <div className="empty-state">
              <p>
                {query
                  ? "No tech packs match this search."
                  : "No packs yet. Start one in Tech packs."}
              </p>
              {query && (
                <StudioButton
                  className="secondary"
                  onClick={() => onQueryChange("")}
                >
                  Clear search
                </StudioButton>
              )}
            </div>
          )}
        </div>
      ) : tab === "shares" ? (
        <Card className="panel gap-0 p-6">
          <h2>Shared snapshots</h2>
          <p>
            Links expire after seven days. Create a new snapshot to share later
            edits.
          </p>
          {state.shares?.length ? (
            state.shares.map((s) => (
              <article className="list-row" key={s.id}>
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    {s.revoked
                      ? "Revoked"
                      : s.expiresAt < Date.now()
                        ? "Expired"
                        : `Active until ${date(s.expiresAt)}`}
                  </small>
                </span>
                <StudioButton
                  className="secondary"
                  disabled={s.revoked || task.busy}
                  onClick={() =>
                    task.run(async () => {
                      await post(api, `/shares/${s.id}/revoke`, {});
                      await onRefresh();
                    })
                  }
                >
                  Revoke
                </StudioButton>
              </article>
            ))
          ) : (
            <p className="muted">
              No shared links. Open an image, collection or pack to share a
              snapshot.
            </p>
          )}
        </Card>
      ) : (
        <>
          <div className="filter-bar workspace-filters">
            <StudioSelect
              aria-label="Image type"
              value={kind}
              onValueChange={(nextValue) => setKind(nextValue)}
            >
              <option value="all">All types</option>
              {[
                ["mockup", "Mockups"],
                ["cad", "CAD"],
                ["fabric", "Fabrics"],
                ["graphic", "Graphics"],
                ["campaign", "Campaign"],
                ["catalog", "Catalog"],
                ["avatar", "Avatars"],
                ["multiview", "Multi-view"],
                ["upload", "Uploads"],
              ].map(([id, text]) => (
                <option key={id} value={id}>
                  {text}
                </option>
              ))}
            </StudioSelect>
            <StudioSelect
              aria-label="Filter collection"
              value={collection}
              onValueChange={(nextValue) => setCollection(nextValue)}
            >
              <option value="all">All collections</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </StudioSelect>
            <StudioButton
              className={favorites ? "secondary active" : "secondary"}
              aria-pressed={favorites}
              onClick={() => setFavorites(!favorites)}
            >
              <Heart aria-hidden="true" size={15} /> Favorites
            </StudioButton>
            <StudioButton
              className="secondary"
              onClick={() => {
                setSelecting(!selecting);
                setSelected([]);
              }}
            >
              {selecting ? "Done selecting" : "Select"}
            </StudioButton>
            <span className="muted">{imageCount(images.length)}</span>
          </div>
          {selecting && (
            <section
              className="bulk-toolbar"
              aria-label="Selected image actions"
            >
              <strong>{selected.length} selected</strong>
              <StudioButton
                className="text-button"
                onClick={() =>
                  setSelected(
                    selected.length
                      ? []
                      : images.slice(0, 100).map((a) => a.id),
                  )
                }
              >
                {selected.length
                  ? "Clear selection"
                  : "Select shown (up to 100)"}
              </StudioButton>
              <StudioButton
                className="secondary"
                disabled={!selected.length || task.busy}
                onClick={() => bulk("favorite")}
              >
                Favorite
              </StudioButton>
              <StudioButton
                className="secondary"
                disabled={!selected.length || task.busy}
                onClick={() => bulk("unfavorite")}
              >
                Unfavorite
              </StudioButton>
              <StudioSelect
                aria-label="Move selected images"
                value=""
                disabled={!selected.length || task.busy}
                onValueChange={(nextValue) =>
                  bulk("move", nextValue === "none" ? null : nextValue)
                }
              >
                <option value="" disabled>
                  Move to collection…
                </option>
                <option value="none">Unfile</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </StudioSelect>
              <StudioButton
                className="secondary"
                disabled={!selected.length || selected.length > 20 || task.busy}
                title="Up to 20 images / 64 MB"
                onClick={() =>
                  task.run(() =>
                    download(
                      `/assets/download?ids=${selected.join(",")}`,
                      "bloom-images.zip",
                    ),
                  )
                }
              >
                Download ZIP
              </StudioButton>
              <StudioButton
                className="secondary"
                disabled={!selected.length || task.busy}
                onClick={() => bulk("archive")}
              >
                Archive
              </StudioButton>
            </section>
          )}
          <div className="asset-grid">
            {images.map((a) => (
              <div className="selectable-asset" key={a.id}>
                {selecting && (
                  <label className="asset-checkbox">
                    <StudioCheckbox
                      aria-label={`Select ${a.title}`}
                      checked={selected.includes(a.id)}
                      onCheckedChange={(checked) =>
                        setSelected(
                          checked
                            ? [...selected, a.id]
                            : selected.filter((id) => id !== a.id),
                        )
                      }
                    />
                  </label>
                )}
                {renderAsset(a)}
              </div>
            ))}
          </div>
          {!images.length && (
            <div className="empty-state">
              <h2>No images here yet.</h2>
              <p>Clear a filter, upload an image or start a design.</p>
              <StudioButton
                className="secondary"
                onClick={() => {
                  setKind("all");
                  setCollection("all");
                  setFavorites(false);
                  onQueryChange("");
                }}
              >
                Clear filters
              </StudioButton>
            </div>
          )}
        </>
      )}
    </>
  );
}

export function RecoveryCode({ value, onDone }) {
  const [saved, setSaved] = useState(false);
  const panel = useRef(),
    proceeding = useRef(false);
  useEffect(() => {
    panel.current?.querySelector("button")?.focus();
    const beforeUnload = (e) => {
      if (!saved && !proceeding.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [saved]);
  return (
    <Card
      className="panel recovery-panel gap-0 p-6"
      ref={panel}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          return;
        }
        if (e.key !== "Tab") return;
        const buttons = [...panel.current.querySelectorAll("button")],
          first = buttons[0],
          last = buttons.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      <Lock aria-hidden="true" />
      <h2>Save your recovery code</h2>
      <p>
        This is shown once. Keep it somewhere private; email recovery is not
        connected. Each use replaces the code.
      </p>
      <code className="recovery-code">{value}</code>
      <div className="inline-actions">
        <StudioButton
          className="secondary"
          onClick={() => {
            saveBlob(
              new Blob(
                [
                  `Bloom recovery code\n${value}\nKeep this private. A new code replaces it after recovery.\n`,
                ],
                { type: "text/plain" },
              ),
              "bloom-recovery-code.txt",
            );
            setSaved(true);
          }}
        >
          Download code
        </StudioButton>
        <StudioButton
          className="primary"
          onClick={() => {
            proceeding.current = true;
            onDone();
          }}
        >
          {saved ? "Continue" : "I've saved the code"}
        </StudioButton>
      </div>
    </Card>
  );
}
const enterStudio = () => {
  location.hash = "home";
  location.reload();
};
export function AccountPage({
  account,
  api,
  onTransition = () => {},
  onRecoveryCode,
}) {
  const [mode, setMode] = useState("login"),
    [form, setForm] = useState({
      name: "",
      email: "",
      password: "",
      recoveryCode: "",
    }),
    [code, setCode] = useState(""),
    task = useAction();
  const field = (key, label, type = "text") => (
    <label className="stack-label">
      {label}
      <StudioInput
        type={type}
        value={form[key]}
        autoComplete={
          key === "password"
            ? mode === "login"
              ? "current-password"
              : "new-password"
            : key === "email"
              ? "email"
              : "off"
        }
        minLength={key === "password" ? 12 : undefined}
        maxLength={key === "password" ? 200 : key === "name" ? 100 : 254}
        required
        onValueChange={(nextValue) => setForm({ ...form, [key]: nextValue })}
      />
    </label>
  );
  return (
    <>
      <Intro
        title={account ? "Your account" : "Your own space to create."}
        description={
          account
            ? `Signed in as ${account.email}`
            : "Sign in for a private workspace. The shared guest studio stays separate."
        }
      />
      {code ? (
        <RecoveryCode value={code} onDone={enterStudio} />
      ) : account ? (
        <Card className="panel gap-0 p-6">
          <p>
            <Lock aria-hidden="true" size={16} /> Your new work is private to
            this account unless you create a share link. The original guest
            studio remains shared.
          </p>
          <StudioButton
            className="secondary"
            disabled={task.busy}
            onClick={() =>
              task.run(async () => {
                await post(api, "/account/logout", {});
                enterStudio();
              })
            }
          >
            Sign out
          </StudioButton>
          <Status task={task} />
        </Card>
      ) : (
        <form
          className="panel auth-form"
          onSubmit={(e) => {
            e.preventDefault();
            task.run(async () => {
              onTransition(true);
              try {
                const result = await post(
                  api,
                  `/account/${mode === "signup" ? "signup" : mode === "recover" ? "recover" : "login"}`,
                  form,
                );
                if (result.recoveryCode)
                  (onRecoveryCode || setCode)(result.recoveryCode);
                else enterStudio();
              } catch (error) {
                onTransition(false);
                throw error;
              }
            });
          }}
        >
          <div className="mode-tabs">
            <StudioButton
              type="button"
              className={mode === "login" ? "active" : ""}
              onClick={() => setMode("login")}
            >
              Sign in
            </StudioButton>
            <StudioButton
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => setMode("signup")}
            >
              Create account
            </StudioButton>
          </div>
          {mode === "signup" && field("name", "Your name")}
          {field("email", "Email", "email")}
          {mode === "recover" && field("recoveryCode", "Saved recovery code")}
          {field(
            "password",
            mode === "recover" ? "New password" : "Password",
            "password",
          )}
          <small className="muted">
            At least 12 characters. Your email is a sign-in identifier, not
            verified. Google sign-in and recovery emails are not connected.
          </small>
          <Status task={task} />
          <StudioButton type="submit" className="primary" disabled={task.busy}>
            {task.busy
              ? "Please wait…"
              : mode === "signup"
                ? "Create private account"
                : mode === "recover"
                  ? "Reset password"
                  : "Sign in"}
          </StudioButton>
          <StudioButton
            className="text-button"
            type="button"
            onClick={() => setMode(mode === "recover" ? "login" : "recover")}
          >
            {mode === "recover" ? "Back to sign in" : "Recover with saved code"}
          </StudioButton>
        </form>
      )}
    </>
  );
}

export function AccountSettings({ account, state, api, onRefresh, onAccount }) {
  const logoInput = useRef();
  const p = state.profile,
    [form, setForm] = useState({
      name: p.name || "",
      brand: p.brand || "",
      notes: p.notes || "",
      business: p.business || "",
      bio: p.bio || "",
      website: p.website || "",
      logoAssetId: p.logoAssetId || null,
    }),
    [security, setSecurity] = useState({
      currentPassword: "",
      password: "",
      confirm: "",
    }),
    [code, setCode] = useState(""),
    [sessions, setSessions] = useState([]),
    task = useAction();
  useEffect(() => {
    if (account)
      task.run(async () => setSessions(await api("/account/sessions")));
  }, []);
  const edit = (key, value) => setForm({ ...form, [key]: value });
  const logo = state.assets.find((a) => a.id === form.logoAssetId);
  return (
    <>
      <Intro
        title="Settings"
        description={
          account
            ? `Private studio · ${account.email}`
            : "Shared guest studio. Create an account to keep new work private."
        }
      />
      {!account && (
        <StudioButton
          className="primary account-invitation"
          onClick={onAccount}
        >
          Sign in or create an account
        </StudioButton>
      )}
      <Status task={task} />
      <form
        className="panel profile-form"
        onSubmit={(e) => {
          e.preventDefault();
          task.run(async () => {
            await post(api, "/profile", form);
            await onRefresh();
          }, "Profile saved.");
        }}
      >
        <h2>Profile & brand</h2>
        <div className="select-grid">
          {[
            ["name", "Your name", 100],
            ["brand", "Brand name", 100],
            ["business", "Business name", 200],
            ["website", "Website (https://)", 300],
          ].map(([key, label, length]) => (
            <label key={key}>
              {label}
              <StudioInput
                value={form[key]}
                maxLength={length}
                onValueChange={(nextValue) => edit(key, nextValue)}
              />
            </label>
          ))}
        </div>
        <label className="stack-label">
          Bio
          <StudioTextarea
            value={form.bio}
            maxLength={700}
            rows={2}
            onValueChange={(nextValue) => edit("bio", nextValue)}
          />
        </label>
        <label className="stack-label">
          Brand notes
          <StudioTextarea
            value={form.notes}
            maxLength={1500}
            rows={3}
            onValueChange={(nextValue) => edit("notes", nextValue)}
            placeholder="Aesthetic, materials and direction for your tech packs."
          />
        </label>
        <div className="logo-control">
          {logo && <img src={logo.url} alt="Brand logo" />}
          <div className="logo-description">
            <strong>Brand logo</strong>
            <p>{logo ? logo.title : "No logo selected."}</p>
            <small>Upload your logo as a PNG, JPEG or WebP under 8 MB.</small>
          </div>
          <input
            ref={logoInput}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              task.run(async () => {
                if (
                  !["image/png", "image/jpeg", "image/webp"].includes(
                    file.type,
                  ) ||
                  file.size > 8 * 1024 * 1024
                )
                  throw new Error("Choose a PNG, JPEG or WebP under 8 MB.");
                const data = await new Promise((resolve, reject) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(reader.result);
                  reader.onerror = reject;
                  reader.readAsDataURL(file);
                });
                const asset = await post(api, "/uploads", {
                  name: file.name,
                  data,
                  kind: "base",
                });
                setForm((f) => ({ ...f, logoAssetId: asset.id }));
                await onRefresh();
              }, "Logo uploaded. Save your profile to apply it.");
            }}
          />
          <StudioButton
            className="secondary"
            type="button"
            disabled={task.busy}
            onClick={() => logoInput.current.click()}
          >
            {logo ? "Replace logo" : "Upload logo"}
          </StudioButton>
          {form.logoAssetId && (
            <StudioButton
              className="text-button"
              type="button"
              disabled={task.busy}
              onClick={() => edit("logoAssetId", null)}
            >
              Remove logo
            </StudioButton>
          )}
        </div>
        <StudioButton type="submit" className="primary" disabled={task.busy}>
          Save profile
        </StudioButton>
      </form>
      {account && (
        <>
          <Card className="panel security-panel gap-0 p-6">
            <h2>Security</h2>
            <p>
              {sessions.length} active session{sessions.length === 1 ? "" : "s"}
              . Changing your password signs out other sessions.
            </p>
            <label className="stack-label">
              Current password
              <StudioInput
                type="password"
                autoComplete="current-password"
                value={security.currentPassword}
                onValueChange={(nextValue) =>
                  setSecurity({ ...security, currentPassword: nextValue })
                }
              />
            </label>
            <label className="stack-label">
              New password
              <StudioInput
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={200}
                value={security.password}
                onValueChange={(nextValue) =>
                  setSecurity({ ...security, password: nextValue })
                }
              />
            </label>
            <div className="inline-actions">
              <StudioButton
                className="primary"
                disabled={
                  task.busy ||
                  !security.currentPassword ||
                  security.password.length < 12
                }
                onClick={() =>
                  task.run(async () => {
                    await post(api, "/account/security", {
                      currentPassword: security.currentPassword,
                      password: security.password,
                    });
                    setSecurity({
                      ...security,
                      currentPassword: "",
                      password: "",
                    });
                    setSessions(await api("/account/sessions"));
                  }, "Password changed; other sessions signed out.")
                }
              >
                Change password
              </StudioButton>
              <StudioButton
                className="secondary"
                disabled={task.busy || !security.currentPassword}
                onClick={() =>
                  task.run(async () => {
                    await post(api, "/account/security", {
                      currentPassword: security.currentPassword,
                      revokeOthers: true,
                    });
                    setSessions(await api("/account/sessions"));
                  }, "Other sessions signed out.")
                }
              >
                Sign out other sessions
              </StudioButton>
              <StudioButton
                className="secondary"
                disabled={task.busy || !security.currentPassword}
                onClick={() =>
                  task.run(async () => {
                    const result = await post(api, "/account/security", {
                      currentPassword: security.currentPassword,
                      rotateRecovery: true,
                    });
                    setCode(result.recoveryCode);
                  })
                }
              >
                New recovery code
              </StudioButton>
            </div>
            {code && <RecoveryCode value={code} onDone={() => setCode("")} />}
          </Card>
          <Card className="panel gap-0 p-6">
            <h2>Your data</h2>
            <p>
              Export private workspace metadata as JSON. Download selected image
              files from My work.
            </p>
            <StudioButton
              className="secondary"
              disabled={task.busy}
              onClick={() =>
                task.run(() =>
                  download("/account/export", "bloom-account.json"),
                )
              }
            >
              <Download aria-hidden="true" size={15} /> Export account data
            </StudioButton>
            <StudioDisclosure
              className="danger-zone"
              title={<>Delete account and private workspace</>}
            >
              <p>
                This removes your private account, saved work and share links.
                Shared guest work is untouched. Amounts already set aside for AI
                work remain to enforce the shared spending cap. Export your work
                first.
              </p>
              <label className="stack-label">
                Type DELETE
                <StudioInput
                  value={security.confirm}
                  onValueChange={(nextValue) =>
                    setSecurity({ ...security, confirm: nextValue })
                  }
                />
              </label>
              <p>Enter your current password in Security above.</p>
              <StudioButton
                className="secondary danger"
                disabled={
                  task.busy ||
                  security.confirm !== "DELETE" ||
                  !security.currentPassword
                }
                onClick={() =>
                  task.run(async () => {
                    if (
                      !(await confirmAction(
                        "Permanently delete your account and private work?",
                      ))
                    )
                      return;
                    await api("/account", {
                      method: "DELETE",
                      body: {
                        currentPassword: security.currentPassword,
                        confirm: security.confirm,
                      },
                    });
                    enterStudio();
                  })
                }
              >
                Permanently delete account
              </StudioButton>
            </StudioDisclosure>
          </Card>
        </>
      )}
      <Card className="panel connected-tools gap-0 p-6">
        <h2>Connected tools</h2>
        <div className="list-row">
          <span>Images · MAI 2.7 Flash & Edit</span>
          <strong>{state.providers.fal ? "Connected" : "Not connected"}</strong>
        </div>
        <div className="list-row">
          <span>Claude Haiku 5.5</span>
          <strong>
            {state.providers.claude ? "Connected" : "Not connected"}
          </strong>
        </div>
        <p className="muted">
          Your connections are managed securely. These test allowances are
          shared across all workspaces.
        </p>
      </Card>
    </>
  );
}

export function PlansPage({ state, api }) {
  const [data, setData] = useState(null),
    [period, setPeriod] = useState("monthly"),
    task = useAction();
  const load = async () => {
    const value = await api("/billing");
    setData(value);
    setPeriod(value.preference.period);
  };
  useEffect(() => {
    task.run(load);
  }, []);
  return (
    <>
      <Intro
        title="Plans & usage"
        description="Plan preferences only. No checkout, subscriptions or real-money top-ups."
      />
      <Status task={task} />
      <div className="mode-tabs">
        <StudioButton
          className={period === "monthly" ? "active" : ""}
          onClick={() => setPeriod("monthly")}
        >
          Monthly
        </StudioButton>
        <StudioButton
          className={period === "yearly" ? "active" : ""}
          onClick={() => setPeriod("yearly")}
        >
          Yearly
        </StudioButton>
      </div>
      <div className="plan-grid">
        {[
          [
            "explore",
            "Explore",
            "Free preview",
            "Design tools, original resources, collections and editable tech packs.",
          ],
          [
            "maker",
            "Maker",
            "Pricing not set",
            "A preference for a future individual plan; no extra allowance granted.",
          ],
          [
            "studio",
            "Studio",
            "Pricing not set",
            "A preference for a future team plan; no seats or credits granted.",
          ],
        ].map(([id, title, price, description]) => (
          <Card className="panel plan-card gap-0 p-6" key={id}>
            <h2>{title}</h2>
            <h3>{price}</h3>
            <p>{description}</p>
            <small>
              {period === "monthly" ? "Monthly" : "Yearly"} preference · preview
              only
            </small>
            <StudioButton
              className="secondary"
              disabled={task.busy}
              onClick={() =>
                task.run(async () => {
                  await post(api, "/plans/preference", { plan: id, period });
                  await load();
                }, "Preference saved. No subscription started and no payment taken.")
              }
            >
              {data?.preference.plan === id &&
              data?.preference.period === period ? (
                <>
                  <Check aria-hidden="true" size={15} /> Saved preference
                </>
              ) : (
                "Save preference"
              )}
            </StudioButton>
          </Card>
        ))}
      </div>
      <ProviderBudgets budget={state.budget} />
      <Card className="panel gap-0 p-6">
        <h2>Combined test allowance</h2>
        <p className="big-number">
          {money(Math.max(0, state.budget.limit - state.budget.reserved))}{" "}
          remaining
        </p>
        <p>
          {money(state.budget.reserved)} set aside from the owner's{" "}
          {money(state.budget.limit)} total AI test allowance, shared across
          every workspace. Each AI service has its own limit. These amounts are
          not purchased credits or a final bill.
        </p>
        <p>
          No automatic retries. Failed or uncertain calls retain their
          reservation. Top-ups do not change this cap.
        </p>
        <StudioDisclosure title={<>Reservation history for this studio</>}>
          {data?.usage.length ? (
            data.usage.map((v, i) => (
              <div className="list-row" key={i}>
                <span>{date(v.createdAt)}</span>
                <span>
                  {v.provider === "anthropic"
                    ? "Anthropic"
                    : v.provider === "fal"
                      ? "fal.ai"
                      : "Previous test window"}
                </span>
                <strong>{money(v.amount)}</strong>
              </div>
            ))
          ) : (
            <p>No amounts have been set aside for AI work in this workspace.</p>
          )}
        </StudioDisclosure>
      </Card>
      <Card className="panel gap-0 p-6">
        <h2>Wallet, invoices & resource orders</h2>
        <p>
          Payments are not connected. No payment methods, paid orders or
          invoices exist. Free resource receipts below are not tax invoices.
        </p>
        {data?.orders.map((o) => (
          <div className="list-row" key={o.id}>
            <span>
              <strong>{o.title}</strong>
              <small>Free resource · {date(o.createdAt)}</small>
            </span>
            <StudioButton
              className="text-button"
              onClick={() => saveJSON(o, `bloom-resource-${o.id}.json`)}
            >
              Download receipt
            </StudioButton>
          </div>
        ))}
        <div className="inline-actions">
          <StudioButton
            className="secondary"
            disabled={task.busy}
            onClick={() =>
              task.run(
                () =>
                  post(api, "/feedback", {
                    type: "topup",
                    subject: "Top-up interest",
                    message:
                      "Please share information about future additional AI allowance. No purchase or budget change is authorized.",
                  }),
                "Interest saved locally. No credits added, payment taken or budget changed.",
              )
            }
          >
            Register top-up interest
          </StudioButton>
        </div>
      </Card>
    </>
  );
}

const GUIDES = [
  [
    "Your first design",
    [
      "Open Create and choose a mode.",
      "Describe your garment, fabric or artwork. Use Library for a free reference.",
      "Check the reservation and click Generate. Find the result in My work.",
    ],
  ],
  [
    "Edit without losing your source",
    [
      "Open an image and choose a reference or annotation action.",
      "For a new background, keep Protect garment on to keep your original subject, pose and framing. Check the cutout edges and shadows.",
      "Use Versions to compare; generative edits can still change details.",
    ],
  ],
  [
    "A factory conversation, not a final specification",
    [
      "Select one to four views in Tech packs and review garment inventory.",
      "Start a free document, or explicitly request Claude analysis/drafting.",
      "Edit specification/BOM tables; verify every proposed value against a sample.",
      "Save, export JSON/CSV or Print / PDF. Share a read-only snapshot from My work.",
    ],
  ],
  [
    "Organize and share",
    [
      "Create a collection in My work.",
      "Click Select, choose images and move, favorite, archive or download them.",
      "Share an image, collection or pack. Manage expiry/revocation in Links.",
    ],
  ],
];
export function MorePage({ state, api, onRefresh, onNavigate }) {
  const [tab, setTab] = useState("guides"),
    [form, setForm] = useState({ type: "feedback", subject: "", message: "" }),
    [privacy, setPrivacy] = useState(getPrivacy),
    task = useAction();
  return (
    <>
      <Intro
        title="Help & more"
        description="Guides, updates, feedback and your privacy choices."
      />
      <div className="mode-tabs compact-tabs help-tabs">
        {[
          ["guides", "Guides"],
          ["updates", "What's new"],
          ["feedback", "Contact & feedback"],
          ["privacy", "Privacy"],
          ["terms", "Terms"],
        ].map(([id, title]) => (
          <StudioButton
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => setTab(id)}
          >
            {title}
          </StudioButton>
        ))}
      </div>
      <Status task={task} />
      {tab === "guides" && (
        <>
          <div className="guide-grid">
            {GUIDES.map(([title, steps]) => (
              <Card className="panel gap-0 p-6" key={title}>
                <h2>{title}</h2>
                <ol>
                  {steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
          <Card className="panel gap-0 p-6">
            <h2>Need more?</h2>
            <p>
              Ask Bloom for fashion advice, or open the detailed FAQ. Assistant
              questions use the displayed AI allowance.
            </p>
            <div className="inline-actions">
              <StudioButton
                className="secondary"
                onClick={() => onNavigate("help")}
              >
                Open FAQ
              </StudioButton>
              <a
                className="text-button"
                href="https://github.com/TeddyJubu/loom-fashion-studio"
                target="_blank"
                rel="noreferrer"
              >
                Project on GitHub
              </a>
              <a
                className="text-button"
                href="https://docs.devin.ai"
                target="_blank"
                rel="noreferrer"
              >
                Hosting help
              </a>
            </div>
          </Card>
        </>
      )}
      {tab === "updates" && (
        <Card className="panel gap-0 p-6">
          <h2>Bloom, a calmer studio</h2>
          <p>
            Original reference downloads, collection/bulk tools, expiring shared
            snapshots, private accounts, brand profiles, security and recovery.
            Plans are preview preferences, not paid subscriptions.
          </p>
          <h3>Illustrated tech packs</h3>
          <p>
            Editable inventory, structured specifications and BOM, explicit AI
            illustrations, advice, version checks and JSON/CSV/PDF exports.
          </p>
          <h3>Design workspace</h3>
          <p>
            Create and edit fashion images, choose references for each role,
            place graphics and text, and make Campaign, Catalog or four-angle
            previews.
          </p>
        </Card>
      )}
      {tab === "feedback" && (
        <>
          <form
            className="panel feedback-form"
            onSubmit={(e) => {
              e.preventDefault();
              task.run(async () => {
                await post(api, "/feedback", form);
                setForm({ ...form, subject: "", message: "" });
                await onRefresh();
              }, "Saved to this studio. Nothing was sent externally.");
            }}
          >
            <h2>Contact & feedback</h2>
            <p>
              Save a note here, then export it or open a GitHub issue draft to
              send it. To share it with support, download a copy and send it
              yourself.
            </p>
            <label className="stack-label">
              Topic
              <StudioSelect
                label="Feedback topic"
                value={form.type}
                onValueChange={(nextValue) =>
                  setForm({ ...form, type: nextValue })
                }
              >
                <option value="feedback">Product feedback</option>
                <option value="contact">Contact / help request</option>
              </StudioSelect>
            </label>
            <label className="stack-label">
              Subject
              <StudioInput
                required
                minLength={3}
                maxLength={120}
                value={form.subject}
                onValueChange={(nextValue) =>
                  setForm({ ...form, subject: nextValue })
                }
              />
            </label>
            <label className="stack-label">
              Message
              <StudioTextarea
                required
                minLength={5}
                maxLength={3000}
                rows={5}
                value={form.message}
                onValueChange={(nextValue) =>
                  setForm({ ...form, message: nextValue })
                }
              />
            </label>
            <StudioButton
              type="submit"
              className="primary"
              disabled={task.busy}
            >
              Save note
            </StudioButton>
          </form>
          <Card className="panel gap-0 p-6">
            <h2>Your saved notes</h2>
            {state.feedback?.map((note) => (
              <article className="saved-note" key={note.id}>
                <h3>{note.subject}</h3>
                <p className="preserve-lines">{note.message}</p>
                <small>{date(note.createdAt)} · Saved locally</small>
                <div className="inline-actions">
                  <StudioButton
                    className="text-button"
                    onClick={() => saveJSON(note, "bloom-feedback.json")}
                  >
                    Export note
                  </StudioButton>
                  <a
                    className="text-button"
                    href={`https://github.com/TeddyJubu/loom-fashion-studio/issues/new?title=${encodeURIComponent(note.subject)}&body=${encodeURIComponent(note.message)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open issue draft
                  </a>
                </div>
              </article>
            ))}
            {!state.feedback?.length && <p>No notes saved yet.</p>}
          </Card>
        </>
      )}
      {tab === "privacy" && (
        <>
          <Card className="panel privacy-copy p-6">
            <h2>Privacy in this preview</h2>
            <section>
              <h3>Your account and the guest studio</h3>
              <p>
                Work saved in your account is private to you. The guest studio
                is shared with everyone who can open this app. Creating an
                account does not move guest work into it.
              </p>
            </section>
            <section>
              <h3>What happens when you share</h3>
              <p>
                Anyone with a share link can see the snapshot you chose, not
                your whole workspace. Access ends when the link expires or you
                turn it off.
              </p>
            </section>
            <section>
              <h3>When AI services see your work</h3>
              <p>
                Bloom sends your prompt and selected images to fal.ai or
                Anthropic only when you ask to use their features. Each service
                has its own rules for how long it keeps that information.
                Connection keys stay on the server, not in your browser.
              </p>
            </section>
            <section>
              <h3>Signing in and recovering access</h3>
              <p>
                A small, necessary cookie keeps you signed in for up to seven
                days. Bloom does not verify your email or send password-reset
                emails. Keep your recovery code somewhere safe and offline.
              </p>
            </section>
            <section>
              <h3>Exporting or deleting your account</h3>
              <p>
                Open Settings to export your work or delete your account.
                Deletion removes your private work and images from the running
                app. Copies may remain in hosting backups or with AI services;
                Bloom cannot delete those copies. Spending records stay so the
                studio cannot exceed its AI allowance.
              </p>
            </section>
            <section>
              <h3>No advertising or analytics trackers</h3>
              <p>
                This preview does not load advertising or analytics trackers.
                Fonts are served by Bloom, not requested from a font service
                when you open the app.
              </p>
            </section>
          </Card>
          <Card className="panel gap-0 p-6">
            <h2>On this device</h2>
            <label className="choice-row">
              <StudioCheckbox
                checked={privacy.drafts}
                onCheckedChange={(checked) =>
                  setPrivacy({ ...privacy, drafts: checked })
                }
              />{" "}
              Remember unfinished drafts
            </label>
            <label className="choice-row">
              <StudioCheckbox
                checked={privacy.theme}
                onCheckedChange={(checked) =>
                  setPrivacy({ ...privacy, theme: checked })
                }
              />{" "}
              Remember theme preference
            </label>
            <StudioButton
              className="primary"
              onClick={() =>
                task.run(
                  async () => savePrivacy(privacy),
                  "Privacy choices saved. Disabled drafts and theme preferences have been cleared.",
                )
              }
            >
              Save privacy choices
            </StudioButton>
            <p className="muted">
              These choices apply to this account on this browser, not to saved
              workspace documents. The sign-in cookie is necessary, not optional
              tracking.
            </p>
          </Card>
        </>
      )}
      {tab === "terms" && (
        <Card className="panel prose gap-0 p-6">
          <h2>Preview terms</h2>
          <p>
            Bloom is an experimental fashion-design workspace. You retain your
            input rights; only upload material you are allowed to use. AI
            results may be inaccurate, inconsistent or subject to provider
            restrictions. You are responsible for checking third-party rights
            before commercial use.
          </p>
          <p>
            Original Bloom library sample artwork is CC0. Model photos are under
            the{" "}
            <a
              href="https://www.pexels.com/license/"
              target="_blank"
              rel="noreferrer"
            >
              Pexels License
            </a>
            , not CC0; photographer credits link to each source. The library's
            vector references are not measured CAD. Brush downloads are PNG
            shape sources requiring manual setup, not proprietary Procreate
            brushsets.
          </p>
          <p>
            Tech packs are proposals, not manufacturing approval. Validate all
            measurements, grades, materials, safety and costs with a sample and
            factory. Share links are read-only snapshots, not controlled
            external delivery.
          </p>
          <p>
            Plan selections express preferences only. No subscription, credit
            purchase, payment method or tax invoice is created. Amounts set
            aside for AI work enforce the owner's shared testing allowance and
            are not a customer bill. Access depends on the hosting session being
            available.
          </p>
          <p>
            For questions, use Contact & feedback above. Review these preview
            terms before relying on this app for production.
          </p>
        </Card>
      )}
    </>
  );
}
