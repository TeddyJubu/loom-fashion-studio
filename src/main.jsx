import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  Sparkles,
  LayoutGrid,
  Shirt,
  Scissors,
  Layers,
  Image,
  BookOpen,
  FolderOpen,
  Settings,
  CircleHelp,
  ChevronRight,
  ChevronLeft,
  X,
  Upload,
  Heart,
  Download,
  WandSparkles,
  Check,
  LoaderCircle,
  Search,
  Trash2,
  Clock,
  Menu,
  Sun,
  Moon,
  Send,
  GripVertical,
  Brush,
  RotateCcw,
  FileText,
  Copy,
  SlidersHorizontal,
} from "lucide-react";
import "./style.css";
import { RESERVATIONS, imageReservation } from "../models.js";
import { SHOT_PROMPTS, promptForProtection } from "./studio-prompts.js";
import {
  DictationButton,
  ReferenceInputs,
  ShotControls,
  TutorialModal,
  RotationViewer,
  RevisionCompare,
  RevisionTrail,
  CompositionEditor,
} from "./workflow-controls.jsx";

const MODES = {
  mockup: {
    name: "Mockup",
    label: "Bring a garment to life",
    hint: "An oversized boxy jacket in washed olive cotton twill, sculpted sleeves, oversized patch pockets, brushed silver hardware.",
    icon: Shirt,
  },
  cad: {
    name: "Technical flat",
    label: "Make every seam count",
    hint: "Front and back technical flat of a cropped utility jacket, stand collar, two patch pockets and a concealed zip.",
    icon: Scissors,
  },
  fabric: {
    name: "Fabric",
    label: "Start with the surface",
    hint: "A woven natural linen swatch with an irregular fine charcoal stripe, tactile slub texture.",
    icon: Layers,
  },
  graphic: {
    name: "Graphic",
    label: "Give your idea a signature",
    hint: "An abstract botanical screen print in forest green and warm ivory, simple organic shapes, bold graphic silhouette.",
    icon: Image,
  },
  campaign: {
    name: "Campaign",
    label: "Set the scene",
    hint: "An adult model wearing an oversized olive utility jacket, quiet brutalist courtyard, soft morning light, 35mm editorial.",
    icon: Image,
  },
  catalog: {
    name: "E-commerce",
    label: "Ready for the product page",
    hint: "Olive cotton utility jacket, front-facing product shot, neutral white backdrop, soft even lighting.",
    icon: Shirt,
  },
  avatar: {
    name: "Avatar",
    label: "Find your fitting muse",
    hint: "An adult fashion model, full body, neutral relaxed stance, simple fitted gray top and trousers, studio lighting.",
    icon: LayoutGrid,
  },
  multiview: {
    name: "Multi-view",
    label: "Explore every angle",
    hint: "An olive cotton utility jacket with a stand collar and patch pockets, consistent front, side and back views.",
    icon: RotateCcw,
  },
};
const TEMPLATES = [
  {
    id: "utility",
    title: "The everyday utility",
    kind: "Mockup",
    mode: "mockup",
    color: "#c3c7aa",
    prompt: MODES.mockup.hint,
    art: "jacket",
  },
  {
    id: "linen",
    title: "A softer structure",
    kind: "Fabric",
    mode: "fabric",
    color: "#dfd8c8",
    prompt: MODES.fabric.hint,
    art: "fabric",
  },
  {
    id: "flat",
    title: "Designed in the details",
    kind: "Technical flat",
    mode: "cad",
    color: "#e7e4dc",
    prompt: MODES.cad.hint,
    art: "flat",
  },
  {
    id: "print",
    title: "Nature, reimagined",
    kind: "Graphic",
    mode: "graphic",
    color: "#d1d7c7",
    prompt: MODES.graphic.hint,
    art: "print",
  },
];
const PAGE_OPTIONS = [
  "Overview",
  "Construction",
  "Colorways",
  "Fabric",
  "Size specification",
  "Bill of materials",
  "Graphic placement",
];
async function api(url, options = {}) {
  const r = await fetch("/api" + url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let b;
  try {
    b = await r.json();
  } catch {
    throw new Error("The studio server is unavailable. Please try again.");
  }
  if (!r.ok) throw new Error(b.error || "Request failed");
  return b;
}
const date = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const money = (n) => "$" + Number(n || 0).toFixed(2);
function Art({ type = "jacket", className = "" }) {
  return (
    <svg
      className={"garment-art " + className}
      viewBox="0 0 400 440"
      role="img"
      aria-label={`Original ${type} concept illustration`}
    >
      <defs>
        <pattern
          id={"weave-" + type}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 0H8M0 4H8M0 0V8M4 0V8"
            stroke="currentColor"
            strokeWidth=".4"
            opacity=".25"
          />
        </pattern>
      </defs>
      {type === "fabric" ? (
        <g transform="translate(65 70) rotate(8 140 150)">
          <path
            d="M10 15Q140 -15 270 10L285 300Q150 325 0 300Z"
            fill="#d3c5a5"
          />
          <path
            d="M10 15Q140 -15 270 10L285 300Q150 325 0 300Z"
            fill={"url(#weave-" + type + ")"}
          />
          {Array.from({ length: 13 }, (_, i) => (
            <path
              key={i}
              d={`M${20 + i * 19} 12Q${i * 19} 160 ${i * 21} 309`}
              fill="none"
              stroke="#766c56"
              strokeWidth="2"
              opacity=".5"
            />
          ))}
        </g>
      ) : type === "print" ? (
        <g fill="#3f5b42">
          <path d="M190 356Q180 220 215 85Q240 220 190 356" />
          <path d="M200 280Q66 285 88 170Q198 185 200 280M208 224Q328 214 314 107Q220 130 208 224M188 332Q76 363 68 274Q153 260 188 332M222 163Q135 151 145 68Q224 81 222 163" />
          <path d="M199 363Q221 271 302 256Q306 344 199 363" />
        </g>
      ) : (
        <g
          transform="translate(20 15)"
          stroke={type === "flat" ? "#4b504b" : "#58634c"}
          strokeWidth={type === "flat" ? 2 : 1.4}
          fill={type === "flat" ? "#f7f5ee" : "#7f8c69"}
          strokeLinejoin="round"
        >
          <path d="M142 80L103 98L39 209L83 232L120 167L112 361Q180 376 248 361L240 167L277 232L321 209L257 98L218 80Z" />
          <path
            d="M143 79L154 59H206L218 80L198 111L180 91L162 111Z"
            fill={type === "flat" ? "#f7f5ee" : "#6c795b"}
          />
          <path
            d="M180 94V368M119 160L109 101M241 160L252 102M115 342Q180 352 245 342"
            fill="none"
          />
          <path
            d="M128 159H165V213Q146 220 128 213ZM196 159H233V213Q214 220 196 213Z"
            fill={type === "flat" ? "#f7f5ee" : "#889571"}
          />
          <path
            d="M128 160L146 178L165 160M196 160L214 178L233 160M43 201L88 224M273 224L317 201"
            fill="none"
          />
          {[129, 173, 217, 261, 305, 347].map((y) => (
            <circle
              key={y}
              cx="186"
              cy={y}
              r="2.2"
              fill="#d5d0b7"
              stroke="none"
            />
          ))}
          <path
            d="M121 226Q130 264 118 328M239 226Q229 264 242 328M91 157L61 206M268 157L301 206"
            opacity=".3"
            fill="none"
          />
        </g>
      )}
    </svg>
  );
}
function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 32 32" fill="none">
        <path
          d="M16 16C6 16 3 10 7 6C11 3 16 6 16 16ZM16 16C16 6 22 3 26 7C29 11 26 16 16 16ZM16 16C26 16 29 22 25 26C21 29 16 26 16 16ZM16 16C16 26 10 29 6 25C3 21 6 16 16 16Z"
          stroke="currentColor"
          strokeWidth="2.4"
        />
      </svg>
      <span>
        bloom<span className="logo-dot">.</span>
      </span>
    </div>
  );
}
function App() {
  const [draft] = useState(() => {
    try {
      return (
        JSON.parse(
          localStorage.getItem("bloom-studio-draft") ||
            localStorage.getItem("loom-studio-draft"),
        ) || {}
      );
    } catch {
      return {};
    }
  });
  const [state, setState] = useState({
    assets: [],
    jobs: [],
    collections: [],
    packs: [],
    profile: { name: "Syeed", brand: "Bloom studio" },
    budget: { limit: 5, reserved: 0 },
    providers: {},
  });
  const [page, setPage] = useState(location.hash.slice(1) || "home"),
    [mode, setMode] = useState(MODES[draft.mode] ? draft.mode : "mockup"),
    [prompt, setPrompt] = useState(
      typeof draft.prompt === "string" ? draft.prompt : "",
    ),
    [style, setStyle] = useState(draft.style || "Quiet luxury"),
    [aspect, setAspect] = useState(draft.aspect || "portrait"),
    [count, setCount] = useState(
      [1, 2, 3, 4].includes(draft.count) ? draft.count : 1,
    ),
    [referenceId, setReferenceId] = useState(draft.referenceId || null),
    [backgroundOnly, setBackgroundOnly] = useState(
      draft.backgroundOnly !== false,
    ),
    [references, setReferences] = useState(draft.references || {}),
    [resolution, setResolution] = useState(
      draft.resolution === "2K" ? "2K" : "1K",
    ),
    [operation, setOperation] = useState(draft.operation || "create"),
    [onModel, setOnModel] = useState(!!draft.onModel),
    [transparent, setTransparent] = useState(!!draft.transparent),
    [tutorial, setTutorial] = useState(false),
    [composer, setComposer] = useState(null),
    [selected, setSelected] = useState(null),
    [busy, setBusy] = useState(""),
    [notice, setNotice] = useState(null),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [tab, setTab] = useState("generations"),
    [collection, setCollection] = useState("all"),
    [mobileNav, setMobileNav] = useState(false),
    [theme, setTheme] = useState(
      localStorage.getItem("bloom-theme") ||
        localStorage.getItem("loom-theme") ||
        "light",
    );
  const [packSource, setPackSource] = useState(null),
    [packPages, setPackPages] = useState(PAGE_OPTIONS.slice(0, 6)),
    [packStep, setPackStep] = useState(1),
    [packNotes, setPackNotes] = useState(""),
    [fit, setFit] = useState("Relaxed"),
    [market, setMarket] = useState("Unisex / international"),
    [sampleSize, setSampleSize] = useState("M"),
    [packTitle, setPackTitle] = useState("Collection 01 — production draft"),
    [openPack, setOpenPack] = useState(null),
    [assistant, setAssistant] = useState(false),
    [question, setQuestion] = useState(""),
    [messages, setMessages] = useState([]),
    [showHistory, setShowHistory] = useState(false),
    [compare, setCompare] = useState(false),
    [editPaint, setEditPaint] = useState(false);
  // Resolve the saved ID against the server's current assets, not a stale copy.
  const reference = state.assets.find((a) => a.id === referenceId) || null;
  const hasReferences =
    !!referenceId || Object.values(references).some(Boolean);
  const missingReferences = Object.values(references).some(
    (id) => id && !state.assets.some((a) => a.id === id),
  );
  const effectiveOnModel = mode === "catalog" && onModel;
  const compositionAssets = [...state.assets];
  for (const layer of Object.values(composer?.compositionSources || {})) {
    if (layer && !compositionAssets.some((a) => a.id === layer.id))
      compositionAssets.push(layer);
  }
  const protectGarment =
    !!referenceId &&
    ["campaign", "catalog"].includes(mode) &&
    backgroundOnly &&
    !Object.values(references).some(Boolean) &&
    operation === "create" &&
    !effectiveOnModel;
  const reservation =
    count *
    imageReservation({
      referenceId,
      references,
      resolution,
      backgroundOnly: protectGarment,
    });
  const formError =
    operation === "change-outfit" && !(reference && references.garment)
      ? "Choose a base scene and a garment reference for Change outfit."
      : operation === "change-avatar" && !(reference && references.avatar)
        ? "Choose a base scene and an avatar reference for Change avatar."
        : mode === "multiview" && !(reference || references.garment)
          ? "Choose a garment reference for the turntable."
          : missingReferences
            ? "A reference is unavailable. Clear or replace it before generating."
            : "";
  const startingPrompt = protectGarment
    ? mode === "catalog"
      ? "Empty off-white seamless studio backdrop, soft even lighting, clear floor, no people or products."
      : "Empty sunlit terracotta courtyard, warm textured walls, stone paving, soft morning light, no people."
    : MODES[mode].hint;
  function setReference(asset) {
    setReferenceId(asset?.id || null);
  }
  useEffect(() => {
    try {
      localStorage.setItem(
        "bloom-studio-draft",
        JSON.stringify({
          mode,
          prompt,
          style,
          aspect,
          count,
          referenceId,
          backgroundOnly,
          references,
          resolution,
          operation,
          onModel,
          transparent,
        }),
      );
    } catch {
      // Storage can be unavailable in private/restricted browser contexts.
    }
  }, [
    mode,
    prompt,
    style,
    aspect,
    count,
    referenceId,
    backgroundOnly,
    references,
    resolution,
    operation,
    onModel,
    transparent,
  ]);
  useEffect(() => {
    if (!["campaign", "catalog"].includes(mode)) {
      setOperation("create");
    }
    if (mode !== "catalog") setOnModel(false);
  }, [mode]);
  const uploader = useRef(),
    uploadRole = useRef("base"),
    canvas = useRef(),
    painting = useRef(false),
    last = useRef(null),
    [paintColor, setPaintColor] = useState("#e43e3e");
  async function refresh() {
    try {
      setState(await api("/state"));
    } catch (e) {
      setNotice({ error: true, text: e.message });
    }
  }
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 4000);
    const hash = () => setPage(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", hash);
    return () => {
      clearInterval(id);
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("bloom-theme", theme);
  }, [theme]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(null), 6500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") {
        setTutorial(false);
        setComposer(null);
        setSelected(null);
        setOpenPack(null);
        setAssistant(false);
        setMobileNav(false);
        setShowHistory(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  async function act(label, fn) {
    if (busy) {
      setNotice({
        error: true,
        text: "Another action is running. Wait for it to finish before trying this action.",
      });
      return;
    }
    setBusy(label);
    try {
      return await fn();
    } catch (e) {
      setNotice({ error: true, text: e.message });
    } finally {
      setBusy("");
    }
  }
  function go(p) {
    setPage(p);
    location.hash = p;
    setMobileNav(false);
    setQuery("");
    setFilter("all");
    window.scrollTo(0, 0);
  }
  function studio(m = "mockup", text = "", ref = null) {
    setMode(m);
    setPrompt(text);
    setReference(ref);
    setReferences({});
    setOperation("create");
    setOnModel(false);
    setCompare(false);
    go("studio");
  }
  async function upload(file) {
    if (!file) return;
    const role = uploadRole.current;
    uploadRole.current = "base";
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      setNotice({
        error: true,
        text: "Choose a PNG, JPEG or WebP under 8 MB.",
      });
      return;
    }
    await act("upload", async () => {
      const data = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
      const a = await api("/uploads", {
        method: "POST",
        body: { name: file.name, data, kind: role },
      });
      if (role === "base") setReference(a);
      else {
        setReferences((r) => ({ ...r, [role]: a.id }));
        setBackgroundOnly(false);
        if (["campaign", "catalog"].includes(mode))
          setPrompt((p) => promptForProtection(mode, p, false));
      }
      setPackSource(a);
      await refresh();
      setNotice({ text: "Reference uploaded and selected." });
    });
  }
  async function generate() {
    await act("generate", async () => {
      const j = await api("/generate", {
        method: "POST",
        body: {
          mode,
          prompt,
          style,
          aspect,
          count,
          referenceId: referenceId || undefined,
          backgroundOnly: protectGarment,
          references: Object.fromEntries(
            Object.entries(references).filter(([, id]) => id),
          ),
          resolution,
          operation,
          onModel: effectiveOnModel,
          transparent,
        },
      });
      await refresh();
      setNotice({
        text: "Your idea is on the cutting table. Generation started.",
      });
      setShowHistory(false);
    });
  }
  async function patch(asset, body) {
    try {
      const a = await api("/assets/" + asset.id, { method: "PATCH", body });
      setSelected((s) => (s?.id === a.id ? a : s));
      await refresh();
    } catch (e) {
      setNotice({ error: true, text: e.message });
    }
  }
  async function enhance() {
    await act("enhance", async () => {
      const { answer } = await api("/assistant", {
        method: "POST",
        body: { prompt, purpose: "enhance" },
      });
      setPrompt(answer);
      await refresh();
    });
  }
  async function send() {
    const q = question.trim();
    if (!q) return;
    setQuestion("");
    setMessages((m) => [...m, { role: "you", text: q }]);
    await act("assistant", async () => {
      const { answer } = await api("/assistant", {
        method: "POST",
        body: { prompt: q, purpose: "assistant" },
      });
      setMessages((m) => [...m, { role: "bloom", text: answer }]);
      await refresh();
    });
  }
  async function makePack() {
    await act("techpack", async () => {
      const pack = await api("/techpacks", {
        method: "POST",
        body: {
          assetId: packSource.id,
          title: packTitle,
          pages: packPages,
          fit,
          market,
          sampleSize,
          notes: packNotes,
        },
      });
      setOpenPack(pack);
      await refresh();
    });
  }
  function saveJSON(data, name) {
    const u = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = u;
    a.download = name;
    a.click();
    URL.revokeObjectURL(u);
  }
  function paint(e) {
    if (!painting.current) return;
    const c = canvas.current,
      b = c.getBoundingClientRect(),
      x = ((e.clientX - b.left) * c.width) / b.width,
      y = ((e.clientY - b.top) * c.height) / b.height,
      ctx = c.getContext("2d");
    ctx.strokeStyle = paintColor;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(last.current?.x ?? x, last.current?.y ?? y);
    ctx.lineTo(x, y);
    ctx.stroke();
    last.current = { x, y };
  }
  function startPaint() {
    setEditPaint(true);
    setTimeout(() => {
      const c = canvas.current;
      if (!c || !selected) return;
      const img = new window.Image();
      img.onload = () => {
        // Even an incompressible RGBA PNG stays below the 8 MB upload cap.
        const scale = Math.min(
          1,
          1280 / Math.max(img.naturalWidth, img.naturalHeight),
        );
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      };
      img.src = selected.url;
    }, 30);
  }
  async function usePaint() {
    await act("paint", async () => {
      const a = await api("/uploads", {
        method: "POST",
        body: {
          name: ("Annotated " + selected.title).slice(0, 100),
          data: canvas.current.toDataURL("image/png"),
          parentId: selected.id,
          kind: selected.kind || "garment",
        },
      });
      setSelected(null);
      setEditPaint(false);
      studio(
        "mockup",
        "Refine this garment, using my colored annotations as placement guidance. ",
        a,
      );
      await refresh();
    });
  }
  const outputs = state.assets.filter(
      (a) => a.mode === mode && a.mode !== "upload",
    ),
    active = state.jobs.filter((j) => ["queued", "running"].includes(j.status));
  const shown = state.assets.filter(
    (a) =>
      (tab === "all-assets" ||
        (tab === "uploads" ? a.mode === "upload" : a.mode !== "upload")) &&
      (filter === "all" ||
        (filter === "favorites"
          ? a.favorite
          : a.mode === filter ||
            (filter === "avatar" && a.kind === "avatar"))) &&
      (collection === "all" || a.collectionId === collection) &&
      a.title.toLowerCase().includes(query.toLowerCase()),
  );
  const ButtonIcon = ({ icon: Icon, children, ...props }) => (
    <button {...props}>
      <Icon size={16} />
      {children}
    </button>
  );
  const assetCard = (a) => (
    <article className="asset-card" key={a.id}>
      <button
        className="asset-image"
        onClick={() => {
          setSelected(a);
          setEditPaint(false);
        }}
      >
        <img src={a.url} alt={a.title} loading="lazy" />
      </button>
      <button
        className={"favorite " + (a.favorite ? "is-favorite" : "")}
        aria-label={a.favorite ? "Remove favorite" : "Add favorite"}
        onClick={() => patch(a, { favorite: !a.favorite })}
      >
        <Heart size={16} fill={a.favorite ? "currentColor" : "none"} />
      </button>
      <div className="asset-info">
        <span>
          {MODES[a.mode]?.name || "Upload"} · {date(a.createdAt)}
        </span>
        <h3>{a.title}</h3>
      </div>
    </article>
  );
  const nav = [
    ["home", "Overview", LayoutGrid],
    ["studio", "Design studio", Shirt],
    ["campaign", "Campaign", Image],
    ["catalog", "E-commerce", Layers],
    ["techpack", "Tech packs", FileText],
    ["library", "Inspiration library", BookOpen],
    ["area", "My workspace", FolderOpen],
  ];
  return (
    <>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        ref={uploader}
        onChange={(e) => {
          upload(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <aside className={"sidebar " + (mobileNav ? "mobile-open" : "")}>
        <button className="brand-button" onClick={() => go("home")}>
          <Logo />
        </button>
        <div className="workspace-label">
          <span className="workspace-avatar">S</span>
          <div>
            <strong>{state.profile.brand || "Bloom studio"}</strong>
            <small>Independent workspace</small>
          </div>
          <ChevronRight size={14} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {nav.map(([id, label, Icon]) => (
            <button
              key={id}
              className={
                page === id || (page === "studio" && mode === id)
                  ? "active"
                  : ""
              }
              onClick={() => {
                if (id === "campaign" || id === "catalog") {
                  setMode(id);
                  setCompare(false);
                  go("studio");
                } else go(id);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>
              {id === "studio" && <span className="nav-new">NEW</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="budget-card">
            <div>
              <span>Creative room</span>
              <span>
                {money(Math.max(0, state.budget.limit - state.budget.reserved))}
              </span>
            </div>
            <div className="meter">
              <span
                style={{
                  width: `${Math.min(100, (state.budget.reserved / state.budget.limit) * 100 || 0)}%`,
                }}
              />
            </div>
            <small>of {money(state.budget.limit)} API cap remaining</small>
            <button onClick={() => go("usage")}>
              View usage <ArrowUpRight size={13} />
            </button>
          </div>
          <button onClick={() => go("settings")}>
            <Settings size={17} />
            Studio settings
          </button>
          <button onClick={() => go("help")}>
            <CircleHelp size={17} />
            Help & getting started
          </button>
          <a
            href="https://app.devin.ai/sessions/aefde5bc8d6c46de937b3c299c8cc6fc"
            target="_blank"
            rel="noreferrer"
          >
            Request changes <ArrowUpRight size={12} />
          </a>
        </div>
      </aside>
      <div className="app-shell">
        <header className="topbar">
          <div>
            <button
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              onClick={() => setMobileNav(!mobileNav)}
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb">
              Workspace <ChevronRight size={12} />
              <strong>
                {page === "studio"
                  ? MODES[mode].name
                  : {
                      home: "Overview",
                      techpack: "Tech packs",
                      library: "Inspiration library",
                      area: "My workspace",
                      usage: "Usage",
                      settings: "Settings",
                      help: "Help",
                    }[page] || "Overview"}
              </strong>
            </span>
          </div>
          <div className="topbar-actions">
            <button className="text-button" onClick={() => setTutorial(true)}>
              Quick start
            </button>
            <span className="provider-status">
              <i /> Your independent studio
            </span>
            <button
              className="icon-button"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
            </button>
            <button
              className="avatar"
              aria-label="Open settings"
              onClick={() => go("settings")}
            >
              {state.profile.name?.[0] || "S"}
            </button>
          </div>
        </header>
        <main>
          {page === "home" && (
            <div className="home-page">
              <div className="page-intro">
                <div>
                  <p className="eyebrow">YOUR NEXT COLLECTION STARTS HERE</p>
                  <h1>A little idea. A whole new look.</h1>
                  <p>
                    From the first sketch to the final story. Make it yours.
                  </p>
                </div>
                <span className="edition">THE STUDIO EDIT / 01</span>
              </div>
              <section className="hero">
                <div className="hero-copy">
                  <span className="overline">MEET YOUR CREATIVE WORKBENCH</span>
                  <h2>
                    Less friction.
                    <br />
                    More <em>possibility.</em>
                  </h2>
                  <p>
                    Turn the thing in your head into something
                    <br className="desktop-only" /> you can see, refine, and
                    make.
                  </p>
                  <button
                    className="primary light"
                    onClick={() => {
                      setMode("mockup");
                      go("studio");
                    }}
                  >
                    Create a design <ArrowUpRight size={17} />
                  </button>
                  <small>
                    <span /> Your ideas. Your aesthetic. Your studio.
                  </small>
                </div>
                <div className="hero-art">
                  <span className="art-caption">
                    STUDY 001
                    <br />
                    UTILITY / REIMAGINED
                  </span>
                  <Art />
                  <div className="material-tag">
                    <i /> COTTON TWILL
                    <br />
                    <span>Form meets everyday function</span>
                  </div>
                  <span className="hero-index">01 — 04</span>
                </div>
              </section>
              <section className="panel home-composer">
                <div className="section-heading">
                  <h2>Start with a brief</h2>
                  <button
                    className="text-button"
                    onClick={() => setTutorial(true)}
                  >
                    Take the studio tour
                  </button>
                </div>
                <textarea
                  aria-label="Home design brief"
                  rows={3}
                  maxLength={2500}
                  placeholder="Describe your next garment, fabric or campaign…"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <div className="home-composer-actions">
                  <DictationButton
                    onText={(text) =>
                      setPrompt((p) => `${p} ${text}`.trim().slice(0, 2500))
                    }
                    onError={(text) => setNotice({ error: true, text })}
                  />
                  <button
                    className="secondary"
                    onClick={() => {
                      uploadRole.current = "base";
                      uploader.current.click();
                    }}
                  >
                    Add reference
                  </button>
                  <button className="primary" onClick={() => go("studio")}>
                    {prompt || reference
                      ? "Continue this brief"
                      : "Open Design studio"}
                    <ArrowRight size={16} />
                  </button>
                </div>
                {reference && (
                  <div className="home-reference">
                    <img src={reference.url} alt="Home reference" />
                    <span>{reference.title}</span>
                    <button
                      className="icon-button"
                      aria-label="Clear Home reference"
                      onClick={() => setReference(null)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
                <small>
                  Your brief and selected references stay saved in this browser.
                </small>
              </section>
              <section className="quick-start">
                <div className="section-heading">
                  <h2>What are we making today?</h2>
                  <span>One idea. Endless directions.</span>
                </div>
                <div className="tool-grid">
                  {[
                    [
                      "mockup",
                      "Design a garment",
                      "From a thought to a first look",
                      Shirt,
                    ],
                    [
                      "cad",
                      "Draw a technical flat",
                      "Give your details a clear outline",
                      Scissors,
                    ],
                    [
                      "campaign",
                      "Create a campaign",
                      "Build a world around your work",
                      Image,
                    ],
                    [
                      "techpack",
                      "Build a tech pack",
                      "Take the next step toward making",
                      FileText,
                    ],
                  ].map(([id, title, desc, Icon]) => (
                    <button
                      className="tool-card"
                      key={id}
                      onClick={() => (id === "techpack" ? go(id) : studio(id))}
                    >
                      <span className="tool-icon">
                        <Icon size={21} />
                      </span>
                      <ArrowUpRight className="tool-arrow" size={17} />
                      <h3>{title}</h3>
                      <p>{desc}</p>
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <div className="section-heading">
                  <div>
                    <h2>A starting point, not a finish line</h2>
                    <p>
                      Original concept studies to get your imagination moving.
                    </p>
                  </div>
                  <button className="text-button" onClick={() => go("library")}>
                    Explore the library <ArrowRight size={15} />
                  </button>
                </div>
                <div className="inspiration-grid">
                  {TEMPLATES.map((t) => (
                    <button
                      className="inspiration-card"
                      key={t.id}
                      onClick={() => studio(t.mode, t.prompt)}
                    >
                      <div
                        className="inspiration-art"
                        style={{ background: t.color }}
                      >
                        <Art type={t.art} />
                        <span>
                          <ArrowUpRight size={17} />
                        </span>
                      </div>
                      <small>{t.kind.toUpperCase()} / CONCEPT STUDY</small>
                      <h3>{t.title}</h3>
                    </button>
                  ))}
                </div>
              </section>
              {state.assets.length > 0 && (
                <section>
                  <div className="section-heading">
                    <h2>Fresh from your studio</h2>
                    <button className="text-button" onClick={() => go("area")}>
                      View workspace <ArrowRight size={15} />
                    </button>
                  </div>
                  <div className="asset-grid">
                    {state.assets.slice(0, 4).map(assetCard)}
                  </div>
                </section>
              )}
              <footer>
                <Logo />
                <span>Made for the way you imagine.</span>
                <span>Powered by fal.ai & Claude</span>
              </footer>
            </div>
          )}
          {page === "studio" && (
            <div className="studio-page">
              <div className="page-intro compact">
                <div>
                  <p className="eyebrow">THE CREATIVE WORKBENCH</p>
                  <h1>{MODES[mode].label}</h1>
                </div>
                <button
                  className="secondary"
                  onClick={() => setShowHistory(true)}
                >
                  <Clock size={16} /> History{" "}
                  {state.jobs.length > 0 && `(${state.jobs.length})`}
                </button>
              </div>
              <div className="mode-tabs">
                {Object.entries(MODES).map(([id, m]) => (
                  <button
                    key={id}
                    className={mode === id ? "active" : ""}
                    onClick={() => {
                      setMode(id);
                      setCompare(false);
                    }}
                  >
                    <m.icon size={15} />
                    {m.name}
                  </button>
                ))}
              </div>
              <div className="workbench">
                <section className="composer">
                  <div className="panel-heading">
                    <span>01 / THE IDEA</span>
                    <Sparkles size={16} />
                  </div>
                  <label htmlFor="design-prompt">
                    {protectGarment
                      ? "Describe the new background"
                      : "Describe your vision"}
                  </label>
                  <textarea
                    id="design-prompt"
                    rows="7"
                    placeholder={startingPrompt}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    maxLength={2500}
                  />
                  <div className="prompt-tools">
                    <DictationButton
                      onText={(text) =>
                        setPrompt((p) => `${p} ${text}`.trim().slice(0, 2500))
                      }
                      onError={(text) => setNotice({ error: true, text })}
                    />
                    <button
                      className="text-button"
                      disabled={!!busy || prompt.trim().length < 3}
                      onClick={enhance}
                    >
                      {busy === "enhance" ? (
                        <LoaderCircle className="spin" size={14} />
                      ) : (
                        <WandSparkles size={14} />
                      )}{" "}
                      Refine with Claude
                    </button>
                    <span>{prompt.length}/2500</span>
                  </div>
                  <ShotControls
                    mode={mode}
                    operation={operation}
                    onOperation={(value) => {
                      setOperation(value);
                      setBackgroundOnly(false);
                      setPrompt((p) => promptForProtection(mode, p, false));
                    }}
                    onModel={onModel}
                    setOnModel={(enabled) => {
                      setOnModel(enabled);
                      if (enabled) {
                        setBackgroundOnly(false);
                        setPrompt((p) => promptForProtection(mode, p, false));
                      }
                    }}
                  />
                  <label>
                    Base / scene reference{" "}
                    <span className="optional">optional</span>
                  </label>
                  {reference ? (
                    <div className="reference-selected">
                      <img src={reference.url} alt="Selected reference" />
                      <div>
                        <strong>{reference.title}</strong>
                        <small>
                          {protectGarment
                            ? "Original subject · new background"
                            : "Image-guided · MAI 2.7 Edit"}
                        </small>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="Remove reference"
                        onClick={() => setReference(null)}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ) : (
                    <button
                      className="upload-zone"
                      onClick={() => uploader.current.click()}
                    >
                      <Upload size={21} />
                      <strong>Bring your own reference</strong>
                      <small>PNG, JPG or WebP · up to 8 MB</small>
                    </button>
                  )}
                  {referenceId && !reference && (
                    <p className="info-note">
                      Your saved reference is loading or no longer available.{" "}
                      <button
                        className="text-button"
                        onClick={() => setReference(null)}
                      >
                        Clear selection
                      </button>
                    </p>
                  )}
                  {reference && ["campaign", "catalog"].includes(mode) && (
                    <div className="background-edit-option">
                      <label>
                        <input
                          type="checkbox"
                          checked={protectGarment}
                          disabled={
                            Object.values(references).some(Boolean) ||
                            operation !== "create" ||
                            effectiveOnModel
                          }
                          onChange={(e) => {
                            const enabled = e.target.checked;
                            setBackgroundOnly(enabled);
                            setPrompt((p) =>
                              promptForProtection(mode, p, enabled),
                            );
                          }}
                        />
                        Protect garment · background only
                      </label>
                      <small>
                        Describe only the new setting. Keeps the original
                        subject, pose and framing; only the background changes.
                        Review cutout edges and shadows. Turn off to change the
                        garment or pose.
                      </small>
                    </div>
                  )}
                  <ReferenceInputs
                    assets={state.assets}
                    references={references}
                    mode={mode}
                    onChange={(role, id) => {
                      setReferences((r) => ({ ...r, [role]: id }));
                      if (id) {
                        setBackgroundOnly(false);
                        if (["campaign", "catalog"].includes(mode))
                          setPrompt((p) => promptForProtection(mode, p, false));
                      }
                    }}
                    onUpload={(role) => {
                      uploadRole.current = role;
                      uploader.current.click();
                    }}
                  />
                  <div className="select-grid">
                    <label>
                      Art direction
                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value)}
                      >
                        {[
                          "Quiet luxury",
                          "Studio",
                          "Modern magazine",
                          "Streetwear",
                          "Black and white",
                          "35mm street",
                          "Polaroid editorial",
                          "E-commerce",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Aspect ratio
                      <select
                        value={aspect}
                        disabled={protectGarment}
                        onChange={(e) => setAspect(e.target.value)}
                      >
                        {protectGarment && (
                          <option value={aspect}>
                            Original reference framing
                          </option>
                        )}
                        {!protectGarment && (
                          <>
                            <option value="portrait">Portrait · 3:4</option>
                            <option value="square">Square · 1:1</option>
                            <option value="landscape">Landscape · 4:3</option>
                          </>
                        )}
                      </select>
                    </label>
                    <label>
                      Images
                      <select
                        value={count}
                        onChange={(e) => setCount(Number(e.target.value))}
                      >
                        {[1, 2, 3, 4].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Engine
                      <div className="static-field">
                        {protectGarment
                          ? "MAI 2.7 Edit · protected"
                          : hasReferences
                            ? "MAI 2.7 Edit"
                            : "MAI 2.7 Flash"}
                      </div>
                    </label>
                    <label>
                      Output resolution
                      <select
                        aria-label="Output resolution"
                        value={resolution}
                        onChange={(e) => setResolution(e.target.value)}
                      >
                        <option value="1K">1K · draft</option>
                        <option value="2K">2K · detailed</option>
                      </select>
                    </label>
                  </div>
                  {mode === "graphic" && (
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={transparent}
                        onChange={(e) => setTransparent(e.target.checked)}
                      />
                      Transparent PNG background
                    </label>
                  )}
                  {mode === "multiview" && (
                    <p className="info-note">
                      Creates four discrete garment views with drag, click and
                      keyboard angle controls. Uses a square 2×2 sheet, not a 3D
                      mesh. Inspect AI view consistency.
                    </p>
                  )}
                  <div className="generation-cost">
                    <span>Budget reservation</span>
                    <strong>{money(reservation)}</strong>
                  </div>
                  <button
                    className="primary full"
                    disabled={
                      !!busy ||
                      (!!referenceId && !reference) ||
                      prompt.trim().length < 8 ||
                      active.length >= 2 ||
                      !!formError ||
                      state.budget.reserved + reservation > state.budget.limit
                    }
                    onClick={generate}
                  >
                    {busy === "generate" ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <Sparkles size={16} />
                    )}{" "}
                    Generate {count > 1 ? `${count} images` : "design"}{" "}
                    <ArrowRight size={16} />
                  </button>
                  {formError && <p className="info-note">{formError}</p>}
                  <small className="model-note">
                    {protectGarment
                      ? "The original subject is composited onto a new scene. Mask edges and scene lighting may need refinement."
                      : hasReferences
                        ? "Your reference guides the image. Fine details can change."
                        : `Prompt-only generation · ${resolution} output.`}
                    <br />
                    Reservations are conservative ceilings, not provider
                    invoices.
                  </small>
                </section>
                <section className="output-panel">
                  <div className="panel-heading">
                    <span>02 / THE POSSIBILITIES</span>
                    <button
                      className="text-button"
                      disabled={state.assets.length < 2}
                      onClick={() => setCompare(!compare)}
                    >
                      {compare ? "Gallery" : "Compare revisions"}
                    </button>
                  </div>
                  {active.some((j) => j.mode === mode) && (
                    <div className="generating">
                      <LoaderCircle className="spin" size={22} />
                      <div>
                        <strong>Shaping your idea…</strong>
                        <span>
                          You can keep exploring. We’ll save it in your
                          workspace.
                        </span>
                      </div>
                    </div>
                  )}
                  {compare ? (
                    <RevisionCompare assets={state.assets} mode={mode} />
                  ) : outputs.length ? (
                    <div
                      className={"output-grid " + (compare ? "comparison" : "")}
                    >
                      {(compare
                        ? outputs.slice(0, 2)
                        : outputs.slice(0, 6)
                      ).map(assetCard)}
                    </div>
                  ) : (
                    <div className="empty-output">
                      <div className="empty-frame">
                        <Art
                          type={
                            mode === "cad"
                              ? "flat"
                              : mode === "fabric"
                                ? "fabric"
                                : mode === "graphic"
                                  ? "print"
                                  : "jacket"
                          }
                        />
                      </div>
                      <span className="eyebrow">
                        A LITTLE SPACE FOR SOMETHING NEW
                      </span>
                      <h2>Your next idea goes here.</h2>
                      <p>
                        Describe it, add a reference if you like,
                        <br />
                        and see where your imagination takes you.
                      </p>
                      <button
                        className="text-button"
                        onClick={() => setPrompt(startingPrompt)}
                      >
                        Try a starting prompt <ArrowRight size={14} />
                      </button>
                    </div>
                  )}
                </section>
                <aside className="reference-shelf">
                  <div className="panel-heading">
                    <span>YOUR SHELF</span>
                    <button
                      className="icon-button"
                      aria-label="Upload to shelf"
                      onClick={() => uploader.current.click()}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <p>Use an image as your starting point.</p>
                  {state.assets.length ? (
                    <div className="shelf-grid">
                      {state.assets.slice(0, 16).map((a) => (
                        <button
                          key={a.id}
                          className={reference?.id === a.id ? "selected" : ""}
                          onClick={() => setReference(a)}
                          title={a.title}
                        >
                          <img src={a.url} alt={a.title} />
                          {reference?.id === a.id && (
                            <span>
                              <Check size={12} />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="shelf-empty">
                      <Layers size={25} />
                      <p>Your uploads and generations will live here.</p>
                    </div>
                  )}
                  <button className="text-button" onClick={() => go("library")}>
                    Browse concepts <ArrowUpRight size={14} />
                  </button>
                </aside>
              </div>
            </div>
          )}
          {page === "library" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">MAKE IT YOUR OWN</p>
                  <h1>A spark for your next idea.</h1>
                  <p>
                    Original prompt studies. Choose a direction, then change
                    everything.
                  </p>
                </div>
              </div>
              <div className="mode-tabs">
                {Object.entries(MODES).map(([id, m]) => (
                  <button
                    className={filter === id ? "active" : ""}
                    key={id}
                    onClick={() => setFilter(id)}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
              <div className="inspiration-grid library-grid">
                {(filter === "all"
                  ? TEMPLATES
                  : TEMPLATES.filter((t) => t.mode === filter)
                ).map((t) => (
                  <button
                    className="inspiration-card"
                    key={t.id}
                    onClick={() => studio(t.mode, t.prompt)}
                  >
                    <div
                      className="inspiration-art"
                      style={{ background: t.color }}
                    >
                      <Art type={t.art} />
                      <span>
                        <ArrowUpRight size={18} />
                      </span>
                    </div>
                    <small>ORIGINAL CONCEPT · {t.kind.toUpperCase()}</small>
                    <h3>{t.title}</h3>
                    <p>
                      Use this starting prompt <ArrowRight size={14} />
                    </p>
                  </button>
                ))}
              </div>
              {filter !== "all" &&
                !TEMPLATES.some((t) => t.mode === filter) && (
                  <div className="empty-state">
                    <BookOpen size={30} />
                    <h2>
                      Start a new {MODES[filter]?.name.toLowerCase()} study
                    </h2>
                    <p>
                      No curated assets in this category yet. Make the first one
                      yourself.
                    </p>
                    <button
                      className="primary"
                      onClick={() => studio(filter, MODES[filter]?.hint)}
                    >
                      Open the workbench <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              <p className="info-note">
                These are original vector concept illustrations, not
                AI-generated results or commercial asset packs. Procreate brush
                sales are not included.
              </p>
            </>
          )}
          {page === "area" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">YOUR IDEAS, ALL TOGETHER</p>
                  <h1>Room for the work in progress.</h1>
                  <p>
                    Your generations, references, collections and production
                    drafts.
                  </p>
                </div>
                <div className="inline-actions">
                  <button
                    className="secondary"
                    onClick={() => uploader.current.click()}
                  >
                    <Upload size={16} /> Upload
                  </button>
                  <button className="primary" onClick={() => studio()}>
                    <Plus size={16} /> New design
                  </button>
                </div>
              </div>
              <div className="mode-tabs">
                {[
                  "all-assets",
                  "generations",
                  "collections",
                  "techpacks",
                  "uploads",
                ].map((t) => (
                  <button
                    key={t}
                    className={tab === t ? "active" : ""}
                    onClick={() => {
                      setTab(t);
                      setCollection("all");
                    }}
                  >
                    {
                      {
                        "all-assets": "All pieces",
                        generations: "Generations",
                        collections: "Collections",
                        techpacks: "Tech packs",
                        uploads: "Uploads",
                      }[t]
                    }{" "}
                    <span>
                      {t === "collections"
                        ? state.collections.length
                        : t === "techpacks"
                          ? state.packs.length
                          : state.assets.filter((a) =>
                              t === "all-assets"
                                ? true
                                : t === "uploads"
                                  ? a.mode === "upload"
                                  : a.mode !== "upload",
                            ).length}
                    </span>
                  </button>
                ))}
              </div>
              {tab === "collections" ? (
                <>
                  <div className="section-heading">
                    <h2>Keep a collection in mind.</h2>
                    <button
                      className="secondary"
                      onClick={() => {
                        const name = window.prompt("Collection name");
                        if (name?.trim())
                          act("collection", async () => {
                            await api("/collections", {
                              method: "POST",
                              body: { name },
                            });
                            await refresh();
                          });
                      }}
                    >
                      <Plus size={16} /> New collection
                    </button>
                  </div>
                  <div className="collection-grid">
                    {state.collections.map((c) => (
                      <button
                        key={c.id}
                        className="collection-card"
                        onClick={() => {
                          setCollection(c.id);
                          setTab("all-assets");
                        }}
                      >
                        <FolderOpen size={30} />
                        <h3>{c.name}</h3>
                        <p>
                          {
                            state.assets.filter((a) => a.collectionId === c.id)
                              .length
                          }{" "}
                          pieces
                        </p>
                      </button>
                    ))}
                  </div>
                  {!state.collections.length && (
                    <div className="empty-state">
                      <FolderOpen size={30} />
                      <h2>Every collection starts with one idea.</h2>
                      <p>
                        Create a collection, then add pieces from an image’s
                        detail view.
                      </p>
                    </div>
                  )}
                </>
              ) : tab === "techpacks" ? (
                <PackList
                  packs={state.packs}
                  open={setOpenPack}
                  create={() => go("techpack")}
                />
              ) : (
                <>
                  <div className="filter-bar">
                    <label className="search-field">
                      <Search size={17} />
                      <input
                        aria-label="Search your assets"
                        placeholder="Find a design…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Filter assets"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="all">All types</option>
                      <option value="favorites">Favorites</option>
                      {Object.entries(MODES).map(([id, m]) => (
                        <option key={id} value={id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    {collection !== "all" && (
                      <button
                        className="secondary"
                        onClick={() => setCollection("all")}
                      >
                        {
                          state.collections.find((c) => c.id === collection)
                            ?.name
                        }
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="asset-grid">{shown.map(assetCard)}</div>
                  {!shown.length && (
                    <div className="empty-state">
                      <Shirt size={32} />
                      <h2>
                        {query
                          ? "No pieces match that search."
                          : "Your next collection is waiting."}
                      </h2>
                      <p>
                        {query
                          ? "Try a different phrase or type."
                          : "Generate your first design or bring a reference to the studio."}
                      </p>
                      <button className="primary" onClick={() => studio()}>
                        Create a design <ArrowRight size={16} />
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {page === "techpack" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">FROM IDEA TO CONVERSATION</p>
                  <h1>Give your design a little direction.</h1>
                  <p>
                    Build an editable production draft with Claude. Verify every
                    specification with your factory.
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={() => {
                    go("area");
                    setTab("techpacks");
                  }}
                >
                  <FolderOpen size={16} /> Saved packs
                </button>
              </div>
              <div className="techpack-layout">
                <section className="panel">
                  <div className="steps">
                    <span className={packStep === 1 ? "active" : ""}>
                      01 Source & pages
                    </span>
                    <ChevronRight size={15} />
                    <span className={packStep === 2 ? "active" : ""}>
                      02 Factory notes
                    </span>
                  </div>
                  {packStep === 1 ? (
                    <>
                      <label>Your garment</label>
                      {packSource ? (
                        <div className="pack-source">
                          <img src={packSource.url} alt={packSource.title} />
                          <div>
                            <h3>{packSource.title}</h3>
                            <button
                              className="text-button"
                              onClick={() => setPackSource(null)}
                            >
                              Change source
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          className="upload-zone"
                          onClick={() => uploader.current.click()}
                        >
                          <Upload size={22} />
                          <strong>Upload a garment image</strong>
                          <small>
                            or select one from your workspace on the right
                          </small>
                        </button>
                      )}
                      <label className="stack-label">
                        Pack name
                        <input
                          value={packTitle}
                          onChange={(e) => setPackTitle(e.target.value)}
                          maxLength={100}
                        />
                      </label>
                      <h3 className="subheading">Build your page order</h3>
                      <p className="muted">
                        Choose the sections you need. Use the arrows to reorder.
                      </p>
                      <div className="page-checks">
                        {[
                          ...packPages,
                          ...PAGE_OPTIONS.filter((p) => !packPages.includes(p)),
                        ].map((p, i) => (
                          <div key={p}>
                            <label>
                              <input
                                type="checkbox"
                                checked={packPages.includes(p)}
                                onChange={() =>
                                  setPackPages(
                                    packPages.includes(p)
                                      ? packPages.filter((x) => x !== p)
                                      : [...packPages, p],
                                  )
                                }
                              />
                              {p}
                            </label>
                            {packPages.includes(p) && (
                              <div className="inline-actions">
                                <button
                                  className="icon-button"
                                  aria-label={"Move " + p + " up"}
                                  disabled={i === 0}
                                  onClick={() =>
                                    setPackPages((a) => {
                                      const b = [...a];
                                      [b[i - 1], b[i]] = [b[i], b[i - 1]];
                                      return b;
                                    })
                                  }
                                >
                                  ↑
                                </button>
                                <button
                                  className="icon-button"
                                  aria-label={"Move " + p + " down"}
                                  disabled={i === packPages.length - 1}
                                  onClick={() =>
                                    setPackPages((a) => {
                                      const b = [...a];
                                      [b[i + 1], b[i]] = [b[i], b[i + 1]];
                                      return b;
                                    })
                                  }
                                >
                                  ↓
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="select-grid">
                        <label>
                          Fit
                          <select
                            value={fit}
                            onChange={(e) => setFit(e.target.value)}
                          >
                            {["Relaxed", "Regular", "Oversized", "Fitted"].map(
                              (v) => (
                                <option key={v}>{v}</option>
                              ),
                            )}
                          </select>
                        </label>
                        <label>
                          Sample size
                          <select
                            value={sampleSize}
                            onChange={(e) => setSampleSize(e.target.value)}
                          >
                            {["XS", "S", "M", "L", "XL", "Custom / verify"].map(
                              (v) => (
                                <option key={v}>{v}</option>
                              ),
                            )}
                          </select>
                        </label>
                      </div>
                      <label className="stack-label">
                        Market
                        <input
                          value={market}
                          onChange={(e) => setMarket(e.target.value)}
                          maxLength={100}
                        />
                      </label>
                      <button
                        className="primary full"
                        disabled={
                          !packSource || !packPages.length || !packTitle.trim()
                        }
                        onClick={() => setPackStep(2)}
                      >
                        Factory notes <ArrowRight size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <label htmlFor="factory-notes">
                        What should your factory know?
                      </label>
                      <textarea
                        id="factory-notes"
                        rows={8}
                        value={packNotes}
                        onChange={(e) => setPackNotes(e.target.value)}
                        placeholder="Material preferences, intended use, important details, target measurements…"
                        maxLength={2000}
                      />
                      <div className="pack-summary">
                        <h3>{packTitle}</h3>
                        <p>
                          {packPages.length} sections · {fit} fit · Sample{" "}
                          {sampleSize}
                        </p>
                        <p>{packPages.join(" / ")}</p>
                      </div>
                      <p className="info-note">
                        AI draft only. Measurements, composition, costing and
                        construction are proposals, not measured facts. Review
                        with a pattern maker before production.
                      </p>
                      <div className="generation-cost">
                        <span>Conservative API reservation</span>
                        <strong>{money(RESERVATIONS.techpack)}</strong>
                      </div>
                      <button
                        className="primary full"
                        disabled={
                          !!busy ||
                          state.budget.reserved + RESERVATIONS.techpack >
                            state.budget.limit
                        }
                        onClick={makePack}
                      >
                        {busy === "techpack" ? (
                          <LoaderCircle className="spin" size={17} />
                        ) : (
                          <FileText size={17} />
                        )}{" "}
                        {busy === "techpack"
                          ? "Preparing your draft…"
                          : "Generate draft tech pack"}
                      </button>
                      <button
                        className="text-button back"
                        onClick={() => setPackStep(1)}
                      >
                        <ChevronLeft size={14} /> Back to pages
                      </button>
                    </>
                  )}
                </section>
                <aside className="panel pack-shelf">
                  <div className="panel-heading">
                    <span>CHOOSE A SOURCE</span>
                    <Shirt size={18} />
                  </div>
                  {state.assets.length ? (
                    <div className="shelf-grid">
                      {state.assets.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setPackSource(a)}
                          className={packSource?.id === a.id ? "selected" : ""}
                        >
                          <img src={a.url} alt={a.title} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">
                      <Art />
                      <h3>Start with a garment.</h3>
                      <p>
                        Generate a mockup or upload your own design to begin.
                      </p>
                      <button className="secondary" onClick={() => studio()}>
                        Open design studio <ArrowRight size={16} />
                      </button>
                    </div>
                  )}
                </aside>
              </div>
            </>
          )}
          {page === "settings" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">MAKE YOURSELF AT HOME</p>
                  <h1>Your studio, your signature.</h1>
                  <p>
                    This is a shared workspace behind Devin session access, not
                    a separate account system.
                  </p>
                </div>
              </div>
              <SettingsForm
                profile={state.profile}
                busy={busy}
                onSave={(body) =>
                  act("profile", async () => {
                    await api("/profile", { method: "POST", body });
                    await refresh();
                    setNotice({ text: "Studio profile saved." });
                  })
                }
              />
              <section className="panel settings-panel">
                <h2>Connected tools</h2>
                <div className="connection">
                  <span>
                    <strong>fal.ai</strong>
                    <small>Microsoft MAI 2.7 Flash + Edit</small>
                  </span>
                  <span
                    className={
                      state.providers.fal ? "connected" : "disconnected"
                    }
                  >
                    {state.providers.fal ? "Connected" : "Not configured"}
                  </span>
                </div>
                <div className="connection">
                  <span>
                    <strong>Claude</strong>
                    <small>Haiku 5.5 · prompts, advice & tech packs</small>
                  </span>
                  <span
                    className={
                      state.providers.claude ? "connected" : "disconnected"
                    }
                  >
                    {state.providers.claude ? "Connected" : "Not configured"}
                  </span>
                </div>
                <p className="muted">
                  API keys stay on the server. No keys are stored in your
                  browser.
                </p>
              </section>
            </>
          )}
          {page === "usage" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">A LITTLE CLARITY</p>
                  <h1>Creative freedom. A clear limit.</h1>
                  <p>
                    No subscriptions, credit packs or checkout. Your connected
                    APIs power this workspace.
                  </p>
                </div>
              </div>
              <div className="usage-grid">
                <section className="panel">
                  <span className="eyebrow">WORKSPACE API CAP</span>
                  <h2 className="big-number">{money(state.budget.limit)}</h2>
                  <p>
                    Hard reservation limit. Increased only with owner
                    permission.
                  </p>
                </section>
                <section className="panel">
                  <span className="eyebrow">RESERVED SO FAR</span>
                  <h2 className="big-number">{money(state.budget.reserved)}</h2>
                  <p>
                    Conservative ceilings, including failed or uncertain
                    requests.
                  </p>
                </section>
                <section className="panel">
                  <span className="eyebrow">ROOM TO EXPLORE</span>
                  <h2 className="big-number">
                    {money(
                      Math.max(0, state.budget.limit - state.budget.reserved),
                    )}
                  </h2>
                  <p>Remaining allowance for all connected API features.</p>
                </section>
              </div>
              <section className="panel">
                <h2>How reservations work</h2>
                <p>
                  Before every paid request, Bloom reserves a conservative
                  amount in a persistent, atomic ledger. No automatic retries.
                  If the request fails or the server restarts, the reservation
                  remains to avoid accidental overspending.
                </p>
                <table>
                  <thead>
                    <tr>
                      <th>Workflow</th>
                      <th>Reservation ceiling</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Prompt-only image · MAI 2.7 Flash</td>
                      <td>{money(RESERVATIONS.generation)} / image</td>
                    </tr>
                    <tr>
                      <td>Image-guided edit · MAI 2.7</td>
                      <td>{money(RESERVATIONS.edit)} / image</td>
                    </tr>
                    <tr>
                      <td>Protected background · original subject</td>
                      <td>{money(RESERVATIONS.protected)} / image</td>
                    </tr>
                    <tr>
                      <td>Claude assistant / prompt refinement</td>
                      <td>{money(RESERVATIONS.assistant)} / request</td>
                    </tr>
                    <tr>
                      <td>Claude tech pack</td>
                      <td>{money(RESERVATIONS.techpack)} / draft</td>
                    </tr>
                  </tbody>
                </table>
                <p className="info-note">
                  This is a local allowance, not a provider invoice or account
                  balance. Spending outside this app is not tracked. Published
                  provider pricing can change.
                </p>
              </section>
            </>
          )}
          {page === "help" && (
            <>
              <div className="page-intro">
                <div>
                  <p className="eyebrow">A GOOD PLACE TO START</p>
                  <h1>Make something only you would make.</h1>
                  <p>A few things to know about your independent studio.</p>
                </div>
              </div>
              <section className="panel help-panel">
                {[
                  [
                    "How do I start?",
                    "Open Design studio, choose a mode and describe your idea. Try a starting prompt if the page feels a little too blank. Generate saves the result to My workspace automatically.",
                  ],
                  [
                    "How do references work?",
                    "Upload a PNG, JPEG or WebP, or select an image from your shelf. Campaign and E-commerce default to Protect garment: MAI 2.7 Edit changes the scene and the original subject is composited on top. Pose and framing stay fixed; inspect cutout edges and shadows. Turn protection off for creative MAI edits, which can change garment details.",
                  ],
                  [
                    "Can I edit part of an image?",
                    "Open an asset and choose Annotate & edit. Draw placement notes, then use that marked-up image as a reference and describe the change. This is generative instruction-guided editing, not pixel-exact masked inpainting.",
                  ],
                  [
                    "How does the turntable work?",
                    "Multi-view generates a 2×2 sheet, saves four angle frames and lets you drag, click or use arrow keys to change angles. These are discrete AI views, not a 3D mesh or a continuous video. Check each panel for consistent construction.",
                  ],
                  [
                    "Are tech packs ready for manufacturing?",
                    "They are AI-assisted drafts, not measured specifications. Verify all dimensions, fabric composition, grades, tolerances, construction and costs with your sample and factory. Export the draft as JSON or use Print / PDF.",
                  ],
                  [
                    "What is included in this first version?",
                    "Design modes, image references, prompt refinement, campaign and e-commerce concepts, asset search, favorites, collections, uploads, image annotations, version comparison, a fashion assistant and draft tech packs. Billing, commerce, proprietary brush packs, independent email/password accounts and real 3D are not included.",
                  ],
                  [
                    "Who can see my workspace?",
                    "People authorized to access this Devin session can use the shared workspace. There is no separate multi-tenant account or billing system. Keep the session available while using the preview.",
                  ],
                ].map(([q, a]) => (
                  <details key={q}>
                    <summary>
                      {q}
                      <Plus size={16} />
                    </summary>
                    <p>{a}</p>
                  </details>
                ))}
              </section>
              <section className="panel workspace-reports">
                <h2>Workspace image issues</h2>
                <p>
                  Saved for this workspace's owner, not sent to an external
                  support service.
                </p>
                {state.reports?.length ? (
                  state.reports.map((report) => (
                    <article key={report.id}>
                      <strong>
                        {state.assets.find((a) => a.id === report.assetId)
                          ?.title || "Removed image"}
                      </strong>
                      <p>{report.message}</p>
                      <small>{date(report.createdAt)} · Saved</small>
                    </article>
                  ))
                ) : (
                  <p className="muted">
                    Open any image and choose Report image issue to save a note
                    here.
                  </p>
                )}
              </section>
            </>
          )}
        </main>
      </div>
      <button
        className="assistant-launcher"
        onClick={() => setAssistant(!assistant)}
      >
        <Sparkles size={17} />
        <span>Ask Bloom</span>
      </button>
      {notice && (
        <div className={"toast " + (notice.error ? "error" : "")} role="status">
          {notice.error ? <CircleHelp size={18} /> : <Check size={18} />}
          <span>{notice.text}</span>
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {assistant && (
        <aside className="assistant-panel">
          <div className="modal-heading">
            <div>
              <Sparkles size={18} />
              <h2>Your studio partner</h2>
            </div>
            <button
              className="icon-button"
              aria-label="Close assistant"
              onClick={() => setAssistant(false)}
            >
              <X size={18} />
            </button>
          </div>
          <p className="assistant-intro">
            A second pair of eyes, powered by Claude. Ask about silhouettes,
            materials, or your next direction.
          </p>
          <div className="messages">
            {!messages.length && (
              <div className="suggestions">
                {[
                  "What fabric works for a structured summer jacket?",
                  "Help me plan a cohesive five-piece capsule.",
                ].map((t) => (
                  <button key={t} onClick={() => setQuestion(t)}>
                    {t}
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={"message " + m.role}>
                <small>{m.role === "you" ? "YOU" : "BLOOM"}</small>
                <p>{m.text}</p>
              </div>
            ))}
            {busy === "assistant" && (
              <LoaderCircle className="spin" size={18} />
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              rows={2}
              aria-label="Ask Bloom"
              placeholder="What’s on your mind?"
              value={question}
              maxLength={3000}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button
              className="primary"
              aria-label="Send question"
              disabled={!!busy || question.trim().length < 3}
            >
              <Send size={17} />
            </button>
          </form>
          <small className="model-note">
            $0.03 reserved per request. Advice is not a production guarantee.
          </small>
        </aside>
      )}
      {showHistory && (
        <div className="modal-backdrop" onClick={() => setShowHistory(false)}>
          <section
            className="modal history-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Generation history"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading">
              <h2>On your cutting table</h2>
              <button
                className="icon-button"
                aria-label="Close history"
                onClick={() => setShowHistory(false)}
              >
                <X size={19} />
              </button>
            </div>
            {state.jobs.length ? (
              state.jobs.map((j) => (
                <div className="job-row" key={j.id}>
                  <span className={"job-status " + j.status}>
                    {j.status === "running" ? (
                      <LoaderCircle size={16} className="spin" />
                    ) : j.status === "completed" ? (
                      <Check size={16} />
                    ) : j.status === "failed" ? (
                      <X size={16} />
                    ) : (
                      <Clock size={16} />
                    )}
                  </span>
                  <div>
                    <strong>{j.prompt.slice(0, 90)}</strong>
                    <small>
                      {MODES[j.mode]?.name} · {date(j.createdAt)} · {j.status}
                    </small>
                    {j.error && <p>{j.error}</p>}
                  </div>
                  {j.assetIds?.some((id) =>
                    state.assets.some((a) => a.id === id),
                  ) && (
                    <button
                      className="secondary"
                      onClick={() => {
                        const a = j.assetIds
                          .map((id) => state.assets.find((a) => a.id === id))
                          .find(Boolean);
                        if (a) {
                          setSelected(a);
                          setShowHistory(false);
                        }
                      }}
                    >
                      Open
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Clock size={30} />
                <h3>A fresh start.</h3>
                <p>Your generation history will appear here.</p>
              </div>
            )}
          </section>
        </div>
      )}
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            className="modal asset-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Asset detail"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="asset-preview">
              {editPaint ? (
                <canvas
                  ref={canvas}
                  onPointerDown={(e) => {
                    painting.current = true;
                    last.current = null;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    paint(e);
                  }}
                  onPointerMove={paint}
                  onPointerUp={() => {
                    painting.current = false;
                    last.current = null;
                  }}
                  onPointerCancel={() => {
                    painting.current = false;
                    last.current = null;
                  }}
                />
              ) : (
                <RotationViewer key={selected.id} asset={selected} />
              )}
            </div>
            <div className="asset-detail">
              <div className="modal-heading">
                <span className="eyebrow">
                  {MODES[selected.mode]?.name || "REFERENCE"}
                </span>
                <button
                  className="icon-button"
                  aria-label="Close asset"
                  onClick={() => setSelected(null)}
                >
                  <X size={19} />
                </button>
              </div>
              <h2>{selected.title}</h2>
              <p className="muted">
                {date(selected.createdAt)} · Saved in your workspace
              </p>
              {selected.backgroundOnly && (
                <p className="info-note">
                  Background-only edit · original subject pixels retained inside
                  the cutout. Pose and garment are not regenerated.
                </p>
              )}
              <label>
                Design notes
                <textarea rows={4} value={selected.prompt} readOnly />
              </label>
              <RevisionTrail
                asset={selected}
                assets={state.assets}
                onSelect={(asset) => {
                  setSelected(asset);
                  setEditPaint(false);
                }}
              />
              <div className="detail-actions">
                {editPaint ? (
                  <>
                    <label>
                      Annotation color
                      <input
                        type="color"
                        value={paintColor}
                        onChange={(e) => setPaintColor(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={!!busy}
                      onClick={usePaint}
                    >
                      Use marked-up reference <ArrowRight size={15} />
                    </button>
                    <button className="secondary" onClick={startPaint}>
                      <RotateCcw size={15} /> Clear marks
                    </button>
                    <button
                      className="text-button"
                      onClick={() => setEditPaint(false)}
                    >
                      Cancel annotation
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="primary"
                      onClick={() => {
                        studio("mockup", "", selected);
                        setSelected(null);
                      }}
                    >
                      Use as reference <ArrowRight size={16} />
                    </button>
                    <button className="secondary" onClick={startPaint}>
                      <Brush size={16} /> Annotate & edit
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        setComposer(selected);
                        setSelected(null);
                      }}
                    >
                      Place graphics & text
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        studio(
                          "multiview",
                          "Generate the four standard angles of this exact garment.",
                          selected,
                        );
                        setSelected(null);
                      }}
                    >
                      Create rotation views
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        studio(
                          "campaign",
                          "Dress the model in the garment reference, keeping the original scene.",
                          selected,
                        );
                        setOperation("change-outfit");
                        setBackgroundOnly(false);
                        setSelected(null);
                      }}
                    >
                      Change outfit
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        studio(
                          "campaign",
                          "Use the avatar reference for the model, retaining this outfit and scene.",
                          selected,
                        );
                        setOperation("change-avatar");
                        setBackgroundOnly(false);
                        setSelected(null);
                      }}
                    >
                      Change avatar
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        act("avatar", async () => {
                          await api("/assets/" + selected.id, {
                            method: "PATCH",
                            body: { kind: "avatar" },
                          });
                          setReferences((r) => ({ ...r, avatar: selected.id }));
                          setMode("campaign");
                          setOperation("create");
                          setOnModel(false);
                          setBackgroundOnly(false);
                          setPrompt(
                            "Create an editorial image using this avatar's appearance and the described garment.",
                          );
                          setSelected(null);
                          go("studio");
                          await refresh();
                          setNotice({
                            text: "Avatar saved for reuse. Choose a garment or describe the outfit.",
                          });
                        })
                      }
                    >
                      Use as reusable avatar
                    </button>
                    <button
                      className="secondary"
                      onClick={() =>
                        act("share", async () => {
                          const link = new URL(selected.url, location.origin)
                            .href;
                          if (navigator.clipboard?.writeText)
                            await navigator.clipboard.writeText(link);
                          else
                            window.prompt(
                              "Copy this workspace image link",
                              link,
                            );
                          setNotice({
                            text: "Workspace image link ready. The recipient needs access to this workspace.",
                          });
                        })
                      }
                    >
                      Copy image link
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        const message = window.prompt(
                          "Describe the image issue (saved for the workspace owner; not sent to a provider).",
                        );
                        if (message?.trim())
                          act("report", async () => {
                            await api("/reports", {
                              method: "POST",
                              body: { assetId: selected.id, message },
                            });
                            await refresh();
                            setNotice({
                              text: "Issue saved. Find it under Help → Workspace image issues.",
                            });
                          });
                      }}
                    >
                      Report image issue
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        setPackSource(selected);
                        setSelected(null);
                        setPackStep(1);
                        go("techpack");
                      }}
                    >
                      <FileText size={16} /> Make a tech pack
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        studio(
                          "campaign",
                          SHOT_PROMPTS.campaign[
                            backgroundOnly ? "protected" : "creative"
                          ],
                          selected,
                        );
                        setSelected(null);
                      }}
                    >
                      <Image size={16} /> Create campaign
                    </button>
                    <button
                      className="secondary"
                      onClick={() => {
                        studio(
                          "catalog",
                          SHOT_PROMPTS.catalog[
                            backgroundOnly ? "protected" : "creative"
                          ],
                          selected,
                        );
                        setSelected(null);
                      }}
                    >
                      <Shirt size={16} /> E-commerce shot
                    </button>
                    <a
                      className="secondary button-link"
                      href={selected.url}
                      download={`${selected.title.replace(/[^a-z0-9]/gi, "-")}.png`}
                    >
                      <Download size={16} /> Download image
                    </a>
                    <button
                      className="secondary"
                      onClick={() =>
                        patch(selected, { favorite: !selected.favorite })
                      }
                    >
                      <Heart
                        size={16}
                        fill={selected.favorite ? "currentColor" : "none"}
                      />
                      {selected.favorite ? "Favorited" : "Add favorite"}
                    </button>
                    <label>
                      Add to collection
                      <select
                        value={selected.collectionId || ""}
                        onChange={(e) =>
                          patch(selected, {
                            collectionId: e.target.value || null,
                          })
                        }
                      >
                        <option value="">Unfiled</option>
                        {state.collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="text-button danger"
                      onClick={() => {
                        if (
                          window.confirm(
                            "Remove this asset from the workspace? Saved tech pack text is kept.",
                          )
                        )
                          act("delete", async () => {
                            await api("/assets/" + selected.id, {
                              method: "DELETE",
                            });
                            setSelected(null);
                            await refresh();
                          });
                      }}
                    >
                      <Trash2 size={14} /> Delete from workspace
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
      {tutorial && (
        <TutorialModal
          onClose={() => {
            setTutorial(false);
            try {
              localStorage.setItem("bloom-tour-seen", "yes");
            } catch {}
          }}
          onStart={() => {
            setTutorial(false);
            go("studio");
          }}
        />
      )}
      {composer && (
        <CompositionEditor
          key={composer.id}
          source={
            (composer.placement &&
              compositionAssets.find((a) => a.id === composer.referenceId)) ||
            composer
          }
          initial={
            composer.placement &&
            compositionAssets.some((a) => a.id === composer.referenceId)
              ? composer.placement
              : { graphicId: references.graphic || "" }
          }
          assets={compositionAssets}
          onClose={() => setComposer(null)}
          busy={!!busy}
          onError={(text) => setNotice({ error: true, text })}
          onSave={async (body) =>
            act("composition", async () => {
              const saved = await api("/uploads", { method: "POST", body });
              await refresh();
              setComposer(null);
              setSelected(saved);
              setNotice({
                text: "Composition and editable placement saved. No AI call was made.",
              });
            })
          }
        />
      )}
      {openPack && (
        <div
          className="modal-backdrop pack-backdrop"
          onClick={() => setOpenPack(null)}
        >
          <section
            className="modal pack-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Tech pack draft"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading no-print">
              <h2>Production draft</h2>
              <div className="inline-actions">
                <button
                  className="secondary"
                  onClick={() => saveJSON(openPack, "bloom-techpack.json")}
                >
                  <Download size={15} /> JSON
                </button>
                <button className="primary" onClick={() => window.print()}>
                  <FileText size={15} /> Print / PDF
                </button>
                <button
                  className="icon-button"
                  aria-label="Close tech pack"
                  onClick={() => setOpenPack(null)}
                >
                  <X size={19} />
                </button>
              </div>
            </div>
            <div className="print-pack">
              <Logo />
              <p className="eyebrow">
                {state.profile.brand} / PRODUCTION DRAFT /{" "}
                {date(openPack.createdAt)}
              </p>
              <h1
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) =>
                  setOpenPack((p) => ({ ...p, title: e.target.textContent }))
                }
              >
                {openPack.title}
              </h1>
              <p className="draft-warning">
                AI-ASSISTED DRAFT · All specifications must be verified against
                a physical sample before production.
              </p>
              {(openPack.assetUrl ||
                state.assets.find((a) => a.id === openPack.assetId)?.url) && (
                <img
                  className="pack-garment"
                  src={
                    openPack.assetUrl ||
                    state.assets.find((a) => a.id === openPack.assetId)?.url
                  }
                  alt="Source garment"
                />
              )}
              <p>{openPack.summary}</p>
              {openPack.sections.map((s, i) => (
                <section className="pack-section" key={i}>
                  <span className="eyebrow">
                    SECTION {String(i + 1).padStart(2, "0")}
                  </span>
                  <h2>{s.title}</h2>
                  <div
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) =>
                      setOpenPack((p) => ({
                        ...p,
                        sections: p.sections.map((v, n) =>
                          n === i ? { ...v, content: e.target.innerText } : v,
                        ),
                      }))
                    }
                  >
                    {s.content}
                  </div>
                </section>
              ))}
              <p className="no-print muted">
                Click a title or section to edit before exporting. Edits are
                included in JSON / PDF; the saved original remains unchanged.
              </p>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
function SettingsForm({ profile, busy, onSave }) {
  const [form, setForm] = useState({
    name: profile.name || "",
    brand: profile.brand || "",
    notes: profile.notes || "",
  });
  useEffect(
    () =>
      setForm({
        name: profile.name || "",
        brand: profile.brand || "",
        notes: profile.notes || "",
      }),
    [profile.name, profile.brand, profile.notes],
  );
  return (
    <form
      className="panel settings-panel"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(form);
      }}
    >
      <h2>Studio profile</h2>
      <div className="select-grid">
        <label>
          Your name
          <input
            value={form.name}
            maxLength={100}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Brand name
          <input
            value={form.brand}
            maxLength={100}
            onChange={(e) => setForm({ ...form, brand: e.target.value })}
          />
        </label>
      </div>
      <label className="stack-label">
        Brand notes
        <textarea
          rows={4}
          value={form.notes}
          maxLength={1500}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
          placeholder="Your aesthetic, materials, point of view… included in tech pack drafts."
        />
      </label>
      <button className="primary" disabled={!!busy}>
        <Check size={16} /> Save studio profile
      </button>
    </form>
  );
}
function PackList({ packs, open, create }) {
  return packs.length ? (
    <div className="collection-grid">
      {packs.map((p) => (
        <button className="collection-card" key={p.id} onClick={() => open(p)}>
          <FileText size={28} />
          <h3>{p.title}</h3>
          <p>
            {p.sections.length} sections · {date(p.createdAt)}
          </p>
          <span className="text-button">
            Open draft <ArrowRight size={14} />
          </span>
        </button>
      ))}
    </div>
  ) : (
    <div className="empty-state">
      <FileText size={30} />
      <h2>Your design has a story to tell.</h2>
      <p>Turn a garment image into your first production draft.</p>
      <button className="primary" onClick={create}>
        Build a tech pack <ArrowRight size={16} />
      </button>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
