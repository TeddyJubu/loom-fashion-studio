# Bloom Fashion Studio

An original AI fashion workbench built with React, Express, SQLite, fal.ai and Claude. The illustrations, interface and branding are original. This is a shared first-version studio, not a copy of another app's assets or source.

## Run

Requires Node 24 (uses built-in `node:sqlite`).

```sh
npm ci
npm run build
FAL_KEY=... ANTHROPIC_API_KEY=... DATA_DIR=/absolute/persistent/bloom-data npm start
```

Use environment variables or a secret manager; do not commit keys. For local development, start the API with `npm start` and Vite with `npm run dev` (proxies `/api` and `/media` to port 3000). Production serves the Vite build on `PORT` (default 3000). Keep `DATA_DIR` outside build output; back up its database and media together.

## Workflows

- **Photo to vector:** Create → Technical flat → Photo to vector accepts a combined front/back garment photograph or separate front and back photos. One Claude vision call redraws the visible silhouette and construction into validated geometry; Bloom renders a colored flat and an annotated black-and-white sketch as genuine editable SVG paths, with PNG previews. Download SVGs from the conversion or asset detail, or include them in My work ZIP exports. The shared budget reserves $0.20 per conversion, without automatic retries. Unprovided views are explicitly marked inferred. This is an AI interpretation to refine in a vector editor, not pixel-exact tracing, measured CAD, or confirmed hidden construction. The separate AI raster concept workflow remains available.

- Mockup, technical flat, fabric, graphic, campaign, e-commerce, avatar, and approximate multi-view contact sheets.
- Prompt-only images: `microsoft/mai-image-2.7/flash/text-to-image`. Image-guided edits: `microsoft/mai-image-2.7/edit`. Up to five role-labelled references (base, garment, fabric, graphic, avatar), 1K/2K output and 1–4 images. Each output is a separate single-submit request. Every edit reference is normalized to a maximum 1024px edge to bound token-based cost. Graphic mode can request transparent PNGs.
- Campaign / E-commerce references default to **Protect garment · background only**: BRIA background removal provides a subject mask, MAI 2.7 Edit changes the scene, and Bloom composites the original photograph's RGB pixels inside the mask. The subject, pose and original framing remain fixed; opaque garment interiors are not regenerated. Turn protection off for creative garment/pose edits. Check mask edges, shadows and lighting; automated segmentation is not guaranteed to isolate every detail. Protected outputs retain source dimensions; provider scene edits use source-proportioned dimensions within MAI's 768px minimum-side / 4MP limit.
- Home has a resumable brief/reference composer, browser-supported dictation and a five-step guided quick start. The browser keeps reference roles, mode, prompt, resolution and shot controls across reloads. Saved IDs resolve against the current workspace, so deleted references cannot be submitted. Dictation requires browser support and microphone permission; typing always works.
- Original concept library, uploads, persistent asset gallery, favorites, collections, search and filtering, generation history and errors.
- Compare any two owned images and follow parent/child revision trails. Brush annotations become an image-guided reference, not a true masked-inpainting operation. A separate local compositor places graphics/text using drag, position, scale, rotation and color controls, saving a flattened PNG and reopenable placement recipe without an AI call.
- Campaign/Catalog support explicit Change outfit and Change avatar actions with validated role inputs; Catalog also has On model. Save uploaded/generated images as reusable avatar references. AI appearance and garment fidelity are best-effort, not identity locks. Protected background edits accept only one source, no swaps/on-model action.
- Multi-view requires a garment reference and generates an explicit 2×2 angle sheet, saved as four independent frames for a drag/click/keyboard turntable. The original sheet remains available. Result links require workspace access; image issue notes are saved in Help for the workspace owner, not sent to a provider/helpdesk.
- Claude Haiku 5.5 (`claude-haiku-5-5`) prompt refinement, fashion advice, and vision-assisted draft tech packs. See the tech-pack workflow below.
- Photo-to-vector also keeps Haiku 5.5, using adaptive reasoning with a 20k total output/reasoning cap so a detailed JSON sketch has headroom alongside deliberation. With the 16k input ceiling, the maximum token charge is $0.0116 at the [documented $0.10/$0.50 per million input/output rates](https://platform.claude.com/docs/en/about-claude/pricing), within its unchanged $0.20 reservation; this is a conservative bound, not an invoice.
- Private account workspaces alongside the explicitly shared guest studio, brand profiles/logos, scoped device preferences, security/recovery, sharing, plans preview and help.

## Tech packs

1. Select up to four source views and review an inventory of up to eight garments. Edit it manually for free, or explicitly request Claude image analysis; multiple views can represent one garment. The unsent builder configuration resumes in the same browser.
2. Select and order Overview, Sketch, Construction, Detail, Colorways, Fabric, Size specification, Bill of materials and Graphic placement. Set fit, market, sample size and factory notes. Start an editable document for free, or explicitly request a Claude draft. There are no automatic image calls or hidden batches.
3. Save editable title, summary, inventory, factory brief, page order, garment/page assignments and notes to the workspace. Edit specification/BOM tables cell by cell, adding/removing rows and columns. Unknown dimensions/materials begin as TBD; model-inferred details are proposals, not verified facts. Legacy text-only packs remain editable.
4. Attach existing workspace images to any page for free. For illustrated sections, select a retained active source, 1K/2K resolution and optional direction, then explicitly generate one mockup, flat, detail, construction, fabric, colorway or placement image. The existing guarded MAI Edit queue attaches its completed image to that saved section. Four images per section; up to 24 sections per document. Source and illustration URLs are retained when gallery images are archived.
5. Ask Claude about the saved pack and a selected section. Advice reads that context; replacement notes are applied only by clicking **Apply proposed notes**, then saved explicitly. It does not silently replace tables or approve measurements.
6. Export the current editable JSON, individual tables as CSV, or use Print / PDF for the illustrated document. Printing includes full notes, inventory, factory brief, table cells and captions rather than clipped form controls. Export includes unsaved edits; **Save changes** is required to persist them. Concurrent edits are version-checked instead of overwriting a newer pack.

Paid actions show conservative reservations before submission: analysis and drafting each reserve $0.10 per unique selected source (one to four); a single-source illustration reserves $0.15 at 1K or $0.60 at 2K; pack advice reserves $0.03. These are ceilings, not invoices. Local creation, editing, image attachment and export cost nothing. Fresh model outputs in this phase require a separately authorized paid test; contract tests use stubbed responses and never contact providers.

## Budget

Every paid operation reserves a conservative ceiling in a SQLite transaction before calling a provider. The owner approved **fresh, separate test allowances of $10 for Anthropic and $5 for fal.ai**, shared across all studios and QA processes. Neither provider can borrow the other's unused allowance. The first upgrade writes a one-time cutoff to the canonical ledger: earlier reservations remain unchanged in history, excluded from the new window. Restarting or opening another studio never resets it. Old unclassified budget writers are blocked at reservation before they can submit another paid call; upgrade all paid app/QA processes at cutover. Failed/uncertain requests retain reservations. No automatic retries. Image ceilings are $0.04 per MAI Flash generation, $0.15 per MAI edit, and $0.25 per protected-background output (includes BRIA's fixed $0.018 removal and a source-proportioned MAI edit). MAI bills by text/image tokens, not a flat image fee; these ceilings cover bounded input/output sizes and prompts, not a provider invoice. Claude ceilings are $0.03 per assistant call, $0.10 per source image per tech-pack analysis or draft, and $0.20 per photo-to-vector conversion, with a 16k input-token limit and bounded outputs. Spending outside Bloom is not tracked. Raising either code-enforced ceiling requires explicit owner permission. Keep the same `DATA_DIR` and `USAGE_DB` so saved work and all history survive upgrades.

Image figures above are the 1K single-reference baseline. 2K reserves 4× for output area; creative edits additionally multiply by the number of references. The form shows the full batch reservation before submission. Local graphic/text composition and image issue notes do not reserve provider spend.

## Library, accounts and workspace tools

- The Library has 24 original CC0 vector references across CAD, mockup, fabric, graphic, catalog, editorial, avatar and brush-shape shelves, plus eight full-body Pexels model photographs under the Pexels License (not CC0). In Avatars, choose **Use reference** on a photo to save it privately and open Mockup with its Avatar role selected. Photos download as JPEG with their original framing, at a 2048px maximum edge; no Pexels key is needed at runtime. Credits, original links, dimensions and checksums are retained in `assets/model-references/manifest.json`, with usage notes in that directory's README. Search, favorite, download PNG/SVG or JPEG, acquire free resource receipts or import a reference without a paid call. Brush ZIPs contain PNG shape sources for manual import, not native Procreate brushsets.
- My work supports type/search/favorite/collection filters, selection, atomic bulk filing/favorites/archive, ZIP downloads (20 images / 64 MB), collection rename/delete/reorder, and saved packs.
- Share an image, collection or pack as a seven-day read-only snapshot. Revoke it in My work → Links. Snapshot media is authorized by its random link, while normal private media requires the owner's session. Pack shares exclude factory brief, account profile and provider prompts.
- Email/password accounts create separate private workspaces. The original shared guest studio is preserved and explicitly labeled; registration never claims or transfers it. Passwords use salted scrypt. Random HTTP-only SameSite sessions are stored hashed, expire in seven days and can be revoked. Recovery uses a single-use offline code shown once. Google OAuth, verified email and outbound recovery mail are not configured.
- Settings includes business/bio/website, brand logo, password/security, JSON account export and explicit private account deletion. Deletion revokes links/sessions and removes private records/media, but retains anonymized API reservation amounts. Hosting backups and external-provider retention are outside this deletion workflow.
- Plans are non-payment preferences, with monthly/yearly comparisons, reservation history, free resource receipts and top-up interest. No purchase, wallet balance, subscription, paid entitlement or tax invoice is fabricated. Payments are not connected.
- Help & more includes tutorials, updates, local feedback/contact notes with export/GitHub issue draft handoff, plain-language preview terms/privacy, and device-level draft/theme storage choices. Contact notes are not automatically delivered externally.

## Deployment and isolated QA

Use Node 24+. Keep `DATA_DIR` outside the release checkout and set `COOKIE_SECURE=1` behind HTTPS. Back up SQLite/media before deploying account migrations. Media is no longer an unauthenticated static directory: archived sources remain readable by their owner and through valid chosen share links.

By default, reservations live in `DATA_DIR/studio.sqlite`. For a separate QA data directory with real provider calls, set `USAGE_DB` to the **same absolute SQLite ledger path as the live app**. Do not copy or clear it: every studio and QA process must share the owner's provider-specific limits. `ANTHROPIC_BUDGET_USD` and `FAL_BUDGET_USD` may lower the respective $10/$5 defaults; all processes should use the same settings. The old combined `API_BUDGET_USD` setting is no longer used. Free QA uses empty provider keys and an isolated ledger instead. Build only in an isolated/release checkout, never over the live checkout's `dist`. Before the first canonical-ledger cutover, stop old paid writers, take a consistent SQLite backup for recovery only, then verify every previous usage row's original fields after migration.

## Current boundaries

- Hosting access is still required. The guest studio is shared intentionally; new account workspaces are private. This is not a hosted enterprise identity service.
- Rotation is four discrete AI-generated 2D angles, not real 3D. Creative edits can change details; protected-background edits depend on segmentation edges and lighting.
- Tech packs and vector references are proposals, never measured or approved production instructions.
- No real payments, Google OAuth, recovery email delivery, commercial brush marketplace or native Procreate brushsets.
- Jobs run in process. Interrupted jobs fail on restart rather than being automatically resubmitted and charged again.
- Gallery archive retains files for saved packs/compositions; it is distinct from private account deletion.

## Checks

`npm test` covers budget atomicity/cap handling, generation validation and provider contracts, plus isolated tech-pack API tests for multi-source creation, structured persistence, version conflicts, archived images, in-flight illustration protection, exact draft sections and explicit advice application. All providers are stubbed in tech-pack tests. `npm run build` checks the frontend production bundle. See `.github/workflows/ci.yml` for reproducible CI.
