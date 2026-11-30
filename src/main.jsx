import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useDialogFocus, topDialog } from "./dialog-focus.js";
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
  Wallet,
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
import "./workspace.css";
import "./vector-sketches.css";
import { VectorSketchPanel } from "./vector-sketches.jsx";
import { ProviderBudgets } from "./provider-budgets.jsx";
import { TechPackBuilder, TechPackDocument } from "./techpacks.jsx";
import { studioStorage, setStorageScope, getStorageScope } from "./storage.js";
import {
  LibraryPage,
  WorkspaceGallery,
  AccountPage,
  AccountSettings,
  PlansPage,
  MorePage,
  ShareDialog,
  SharedView,
  RecoveryCode,
} from "./workspace.jsx";
import { RESERVATIONS, imageReservation, canReserve } from "../models.js";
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
async function api(url, options = {}) {
  const r = await fetch("/api" + url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(getStorageScope() ? { "X-Bloom-Workspace": getStorageScope() } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  let b;
  try {
    b = await r.json();
  } catch {
    throw new Error("The studio server is unavailable. Please try again.");
  }
  if (!r.ok)
    throw Object.assign(new Error(b.error || "Request failed"), {
      status: r.status,
      code: b.code,
    });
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
function App({ account, initialState }) {
  useDialogFocus();
  const [draft] = useState(() => {
    try {
      return (
        JSON.parse(
          studioStorage.getItem("bloom-studio-draft") ||
            studioStorage.getItem("loom-studio-draft"),
        ) || {}
      );
    } catch {
      return {};
    }
  });
  const [state, setState] = useState(
    initialState || {
      assets: [],
      jobs: [],
      collections: [],
      packs: [],
      profile: { name: "Syeed", brand: "Bloom studio" },
      budget: { limit: 15, reserved: 0 },
      providers: {},
    },
  );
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
    [workspaceUpload, setWorkspaceUpload] = useState(null),
    [collection, setCollection] = useState("all"),
    [mobileNav, setMobileNav] = useState(false),
    [theme, setTheme] = useState(
      studioStorage.getItem("bloom-theme") ||
        studioStorage.getItem("loom-theme") ||
        "light",
    );
  const [packSource, setPackSource] = useState(null),
    [shareTarget, setShareTarget] = useState(null),
    [accountRecoveryCode, setAccountRecoveryCode] = useState(""),
    [sessionChanged, setSessionChanged] = useState(false),
    [openPack, setOpenPack] = useState(null),
    [assistant, setAssistant] = useState(false),
    [question, setQuestion] = useState(""),
    [messages, setMessages] = useState([]),
    [showHistory, setShowHistory] = useState(false),
    [compare, setCompare] = useState(false),
    [editPaint, setEditPaint] = useState(false);
  const [cadWorkflow, setCadWorkflow] = useState("vector");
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
      studioStorage.setItem(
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
  const authTransition = useRef(false);
  async function refresh() {
    if (authTransition.current) return;
    try {
      const data = await api("/state");
      if (authTransition.current) return;
      if (data.account?.id !== account?.id) {
        setSessionChanged(true);
        return;
      }
      setSessionChanged(false);
      setState(data);
    } catch (e) {
      if (e.code === "workspace_changed" || e.status === 401) {
        setSessionChanged(true);
        return;
      }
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
    studioStorage.setItem("bloom-theme", theme);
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
        const dialog = topDialog();
        if (
          dialog &&
          !dialog.matches(
            ".history-modal,.asset-modal,.tutorial-modal,.composition-modal,.sidebar.mobile-open",
          )
        )
          return;
        setTutorial(false);
        setComposer(null);
        setSelected(null);
        setAssistant(false);
        setMobileNav(false);
        setShowHistory(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 761px)");
    const closeDrawer = () => {
      if (desktop.matches) setMobileNav(false);
    };
    desktop.addEventListener("change", closeDrawer);
    return () => desktop.removeEventListener("change", closeDrawer);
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
    if (m === "cad") setCadWorkflow(text ? "raster" : "vector");
    setPrompt(text);
    setReference(ref);
    setReferences({});
    setOperation("create");
    setOnModel(false);
    setCompare(false);
    go("studio");
  }
  function chooseUpload(role = "base") {
    uploadRole.current = role;
    uploader.current.click();
  }
  async function upload(file) {
    if (!file) return;
    const target =
      page === "area"
        ? "workspace"
        : page === "techpack"
          ? "pack"
          : "reference";
    const role = target === "reference" ? uploadRole.current : "base";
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
      if (target === "reference") {
        if (role === "base") setReference(a);
        else {
          setReferences((r) => ({ ...r, [role]: a.id }));
          setBackgroundOnly(false);
          if (["campaign", "catalog"].includes(mode))
            setPrompt((p) => promptForProtection(mode, p, false));
        }
      }
      if (target === "pack") setPackSource(a);
      await refresh();
      if (target === "workspace") {
        setTab("uploads");
        setQuery("");
        setWorkspaceUpload(a.id);
      }
      setNotice({
        text:
          target === "workspace"
            ? "Uploaded to My work. Your design and tech-pack selections are unchanged."
            : target === "pack"
              ? "Source uploaded and added to this pack."
              : "Reference uploaded and selected.",
      });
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
    ["home", "Home", LayoutGrid],
    ["studio", "Create", Shirt],
    ["techpack", "Tech packs", FileText],
    ["library", "Library", BookOpen],
    ["area", "My work", FolderOpen],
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
      <aside
        id="workspace-navigation"
        className={"sidebar " + (mobileNav ? "mobile-open" : "")}
        role={mobileNav ? "dialog" : undefined}
        aria-modal={mobileNav ? true : undefined}
        aria-label="Workspace navigation"
      >
        {mobileNav && (
          <button
            className="icon-button navigation-close"
            aria-label="Close navigation"
            onClick={() => setMobileNav(false)}
          >
            <X size={18} />
          </button>
        )}
        <button className="brand-button" onClick={() => go("home")}>
          <Logo />
        </button>
        <div className="workspace-label">
          <span className="workspace-avatar">
            {state.assets.find((a) => a.id === state.profile.logoAssetId) ? (
              <img
                src={
                  state.assets.find((a) => a.id === state.profile.logoAssetId)
                    .url
                }
                alt="Brand logo"
              />
            ) : (
              state.profile.brand?.[0] || "B"
            )}
          </span>
          <div>
            <strong>{state.profile.brand || "Bloom studio"}</strong>
            <small>{account ? "Private studio" : "Shared guest studio"}</small>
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
            <small>
              of {money(state.budget.limit)} test allowance remaining
            </small>
            {Object.entries(state.budget.providers || {}).map(
              ([provider, allowance]) => (
                <small key={provider}>
                  {provider === "anthropic" ? "Anthropic" : "fal.ai"}:{" "}
                  {money(Math.max(0, allowance.limit - allowance.reserved))}{" "}
                  left
                </small>
              ),
            )}
            <button onClick={() => go("usage")}>
              View usage <ArrowUpRight size={13} />
            </button>
          </div>
          <button onClick={() => go("plans")}>
            <Wallet size={17} /> Plans & usage
          </button>
          <button onClick={() => go("settings")}>
            <Settings size={17} />
            Studio settings
          </button>
          <button onClick={() => go("more")}>
            <CircleHelp size={17} />
            Help & more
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
      {mobileNav && (
        <div
          className="navigation-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNav(false)}
        />
      )}
      <div className="app-shell">
        <header className="topbar">
          <div>
            <button
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              aria-expanded={mobileNav}
              aria-controls="workspace-navigation"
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
                      account: "Account",
                      plans: "Plans & usage",
                      more: "Help & more",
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
              <i /> {account ? "Private studio" : "Shared guest studio"}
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
              aria-label={
                account ? "Open account" : "Sign in or create account"
              }
              onClick={() => go("account")}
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
                  <button className="secondary" onClick={() => chooseUpload()}>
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
              {mode === "cad" && (
                <div
                  className="flat-workflow-toggle"
                  aria-label="Technical flat workflow"
                >
                  <button
                    aria-pressed={cadWorkflow === "vector"}
                    onClick={() => setCadWorkflow("vector")}
                  >
                    Photo to vector
                  </button>
                  <button
                    aria-pressed={cadWorkflow === "raster"}
                    onClick={() => setCadWorkflow("raster")}
                  >
                    AI raster concept
                  </button>
                </div>
              )}
              {mode === "cad" && cadWorkflow === "vector" ? (
                <VectorSketchPanel
                  assets={state.assets}
                  providers={state.providers}
                  budget={state.budget}
                  api={api}
                  run={act}
                  busy={busy}
                  refresh={refresh}
                  initialSource={references.garment || referenceId}
                />
              ) : (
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
                        disabled={
                          !state.providers.claude ||
                          !!busy ||
                          prompt.trim().length < 3
                        }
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
                    {!state.providers.claude && (
                      <p className="info-note">
                        Writing tools are currently unavailable.
                      </p>
                    )}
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
                        onClick={() => chooseUpload()}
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
                          subject, pose and framing; only the background
                          changes. Review cutout edges and shadows. Turn off to
                          change the garment or pose.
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
                            setPrompt((p) =>
                              promptForProtection(mode, p, false),
                            );
                        }
                      }}
                      onUpload={chooseUpload}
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
                        keyboard angle controls. Uses a square 2×2 sheet, not a
                        3D mesh. Inspect AI view consistency.
                      </p>
                    )}
                    <div className="generation-cost">
                      <span>Budget reservation</span>
                      <strong>{money(reservation)}</strong>
                    </div>
                    <button
                      className="primary full"
                      disabled={
                        !state.providers.fal ||
                        !!busy ||
                        (!!referenceId && !reference) ||
                        prompt.trim().length < 8 ||
                        active.length >= 2 ||
                        !!formError ||
                        !canReserve(state.budget, "fal", reservation)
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
                    {!state.providers.fal && (
                      <p className="info-note" role="status">
                        Image generation is unavailable. You can still upload,
                        compose and organize images.
                      </p>
                    )}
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
                        className={
                          "output-grid " + (compare ? "comparison" : "")
                        }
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
                        onClick={() => chooseUpload()}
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
                    <button
                      className="text-button"
                      onClick={() => go("library")}
                    >
                      Browse concepts <ArrowUpRight size={14} />
                    </button>
                  </aside>
                </div>
              )}
            </div>
          )}
          {page === "library" && (
            <LibraryPage
              api={api}
              onSaved={refresh}
              onUse={async (asset, item) => {
                await refresh();
                setBackgroundOnly(false);
                studio(
                  item.studioMode || item.mode,
                  item.prompt,
                  item.referenceRole ? null : asset,
                );
                if (item.referenceRole)
                  setReferences({ [item.referenceRole]: asset.id });
              }}
            />
          )}
          {page === "area" && (
            <WorkspaceGallery
              state={state}
              api={api}
              onRefresh={refresh}
              renderAsset={assetCard}
              onUpload={() => chooseUpload()}
              uploadId={workspaceUpload}
              onCreate={() => studio()}
              onOpenPack={setOpenPack}
              tab={tab}
              setTab={setTab}
              query={query}
              onQueryChange={setQuery}
              onShare={setShareTarget}
            />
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
              <TechPackBuilder
                initialSource={packSource}
                onSourceConsumed={() => setPackSource(null)}
                assets={state.assets}
                budget={state.budget}
                providers={state.providers}
                api={api}
                onRefresh={refresh}
                onUpload={() => chooseUpload()}
                onError={(text) => setNotice({ error: true, text })}
                onSaved={async (pack) => {
                  setOpenPack(pack);
                  await refresh();
                }}
              />
            </>
          )}
          {page === "settings" && (
            <AccountSettings
              key={account?.id || "guest"}
              account={account}
              state={state}
              api={api}
              onRefresh={refresh}
              onUpload={() => chooseUpload()}
              onAccount={() => go("account")}
              onRecoveryCode={setAccountRecoveryCode}
            />
          )}
          {page === "account" && (
            <AccountPage
              account={account}
              api={api}
              onTransition={(value) => {
                authTransition.current = value;
              }}
              onRecoveryCode={setAccountRecoveryCode}
            />
          )}
          {page === "plans" && <PlansPage state={state} api={api} />}
          {page === "more" && (
            <MorePage
              state={state}
              api={api}
              onRefresh={refresh}
              onNavigate={go}
            />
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
              <ProviderBudgets budget={state.budget} />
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
                      <td>
                        {money(RESERVATIONS.techpack)} / source image, per
                        analysis or draft
                      </td>
                    </tr>
                    <tr>
                      <td>Claude photo to vector · both sketches</td>
                      <td>{money(RESERVATIONS.vectorSketch)} / conversion</td>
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
                    "Image generation/editing, references, local graphic placement, collections and bulk tools, original downloadable resources, illustrated editable tech packs, private accounts, security/recovery, brand settings and read-only sharing. Plans are non-payment preferences. Google sign-in, native Procreate brushsets and real 3D are not connected.",
                  ],
                  [
                    "Who can see my workspace?",
                    "Signed-in accounts have separate private workspaces. The original guest studio remains intentionally shared. Share links expose chosen snapshots until expiry or revocation. Hosting access is still required; keep the session available while using the preview.",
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
              disabled={
                !state.providers.claude || !!busy || question.trim().length < 3
              }
            >
              <Send size={17} />
            </button>
          </form>
          <small className="model-note">
            {!state.providers.claude &&
              "Writing tools are currently unavailable. "}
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
            {state.jobs.some((j) =>
              ["completed", "failed"].includes(j.status),
            ) && (
              <div className="inline-actions">
                <button
                  className="text-button danger"
                  disabled={!!busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Clear finished generation history? Saved designs, tech packs and spending totals stay unchanged. In-progress jobs are kept.",
                      )
                    )
                      act("clear-history", async () => {
                        await api("/history", { method: "DELETE" });
                        await refresh();
                        setNotice({
                          text: "Finished history cleared. Your saved work and spending totals are unchanged.",
                        });
                      });
                  }}
                >
                  <Trash2 size={14} /> Clear finished history
                </button>
              </div>
            )}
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
                    <button
                      className="secondary"
                      onClick={() => {
                        setShareTarget({ type: "asset", id: selected.id });
                        setSelected(null);
                      }}
                    >
                      <ArrowUpRight size={16} /> Share snapshot
                    </button>
                    {selected.vectorUrl && (
                      <a
                        className="secondary button-link"
                        href={selected.vectorUrl}
                        download={`${selected.id}.svg`}
                      >
                        <Download size={16} /> Download editable SVG
                      </a>
                    )}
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
              studioStorage.setItem("bloom-tour-seen", "yes");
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
        <TechPackDocument
          key={openPack.id}
          pack={openPack}
          latestPack={state.packs.find((p) => p.id === openPack.id)}
          assets={state.assets}
          jobs={state.jobs}
          budget={state.budget}
          providers={state.providers}
          profile={state.profile}
          api={api}
          onRefresh={refresh}
          onClose={() => setOpenPack(null)}
          onShare={() => setShareTarget({ type: "pack", id: openPack.id })}
          onSaved={async (pack) => {
            setOpenPack(pack);
            await refresh();
          }}
          onError={(text) => setNotice({ error: true, text })}
        />
      )}
      {shareTarget && (
        <ShareDialog
          target={shareTarget}
          api={api}
          onClose={() => setShareTarget(null)}
          onRefresh={refresh}
        />
      )}
      {accountRecoveryCode && (
        <div
          className="recovery-gate"
          role="dialog"
          aria-modal="true"
          aria-label="Save account recovery code"
        >
          <RecoveryCode
            value={accountRecoveryCode}
            onDone={() => {
              location.hash = "home";
              location.reload();
            }}
          />
        </div>
      )}
      {sessionChanged && (
        <section className="session-notice no-print" role="alert">
          <strong>Your session changed.</strong>
          <p>
            This tab keeps your current work, but cannot save to another
            workspace. Export unsaved edits before reloading.
          </p>
          <button
            className="primary"
            onClick={() => {
              location.hash = "account";
              location.reload();
            }}
          >
            Reload studio
          </button>
        </section>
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
function Boot() {
  const [initialState, setInitialState] = useState(null),
    [error, setError] = useState(""),
    [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const listener = () => setHash(location.hash);
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  useEffect(() => {
    api("/state")
      .then((data) => {
        setStorageScope(data.account?.id);
        setInitialState(data);
      })
      .catch((e) => setError(e.message));
  }, []);
  if (hash.startsWith("#share="))
    return <SharedView key={hash} token={hash.slice(7)} api={api} />;
  if (!initialState)
    return (
      <div className="boot-screen">
        <h1>Bloom</h1>
        <p>{error || "Opening your studio…"}</p>
        {error && (
          <button className="primary" onClick={() => location.reload()}>
            Try again
          </button>
        )}
      </div>
    );
  return <App account={initialState.account} initialState={initialState} />;
}
createRoot(document.getElementById("root")).render(<Boot />);
