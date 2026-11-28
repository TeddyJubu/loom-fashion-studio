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

- Mockup, technical flat, fabric, graphic, campaign, e-commerce, avatar, and approximate multi-view contact sheets.
- Prompt-only images: `microsoft/mai-image-2.7/flash/text-to-image`. Image-guided edits: `microsoft/mai-image-2.7/edit`. Up to five role-labelled references (base, garment, fabric, graphic, avatar), 1K/2K output and 1–4 images. Each output is a separate single-submit request. Every edit reference is normalized to a maximum 1024px edge to bound token-based cost. Graphic mode can request transparent PNGs.
- Campaign / E-commerce references default to **Protect garment · background only**: BRIA background removal provides a subject mask, MAI 2.7 Edit changes the scene, and Bloom composites the original photograph's RGB pixels inside the mask. The subject, pose and original framing remain fixed; opaque garment interiors are not regenerated. Turn protection off for creative garment/pose edits. Check mask edges, shadows and lighting; automated segmentation is not guaranteed to isolate every detail. Protected outputs retain source dimensions; provider scene edits use source-proportioned dimensions within MAI's 768px minimum-side / 4MP limit.
- Home has a resumable brief/reference composer, browser-supported dictation and a five-step guided quick start. The browser keeps reference roles, mode, prompt, resolution and shot controls across reloads. Saved IDs resolve against the current workspace, so deleted references cannot be submitted. Dictation requires browser support and microphone permission; typing always works.
- Original concept library, uploads, persistent asset gallery, favorites, collections, search and filtering, generation history and errors.
- Compare any two owned images and follow parent/child revision trails. Brush annotations become an image-guided reference, not a true masked-inpainting operation. A separate local compositor places graphics/text using drag, position, scale, rotation and color controls, saving a flattened PNG and reopenable placement recipe without an AI call.
- Campaign/Catalog support explicit Change outfit and Change avatar actions with validated role inputs; Catalog also has On model. Save uploaded/generated images as reusable avatar references. AI appearance and garment fidelity are best-effort, not identity locks. Protected background edits accept only one source, no swaps/on-model action.
- Multi-view requires a garment reference and generates an explicit 2×2 angle sheet, saved as four independent frames for a drag/click/keyboard turntable. The original sheet remains available. Result links require workspace access; image issue notes are saved in Help for the workspace owner, not sent to a provider/helpdesk.
- Claude Haiku 5.5 (`claude-haiku-5-5`) prompt refinement, fashion advice, and vision-assisted draft tech packs with ordered sections, fit, sample size, market and factory notes. Edit the exported copy, download JSON, or Print / PDF.
- Shared brand profile, theme preference, provider status, transparent usage and help.

## Budget

Every paid operation reserves a conservative ceiling in a SQLite transaction before calling a provider. Default and maximum allowance: **$5 for this workspace**. Failed/uncertain requests retain reservations. No automatic retries. Image ceilings are $0.04 per MAI Flash generation, $0.15 per MAI edit, and $0.25 per protected-background output (includes BRIA's fixed $0.018 removal and a source-proportioned MAI edit). MAI bills by text/image tokens, not a flat image fee; these ceilings cover bounded input/output sizes and prompts, not a provider invoice. Claude ceilings are $0.03 per assistant call and $0.10 per tech pack, with a 16k input-token limit and bounded outputs. Spending outside Bloom is not tracked. Raising the code-enforced ceiling requires explicit owner permission. Existing workspace data and reservations survive the rename: keep the same `DATA_DIR`; the browser migrates the old theme/draft keys without clearing them.

Image figures above are the 1K single-reference baseline. 2K reserves 4× for output area; creative edits additionally multiply by the number of references. The form shows the full batch reservation before submission. Local graphic/text composition and image issue notes do not reserve provider spend.

## First-version boundaries

- The hosting proxy controls access. All authorized session viewers share the same workspace; no separate email/password accounts, multi-tenancy, password reset, billing, Stripe/Shopify integration or commercial asset marketplace.
- Rotation uses **four discrete generated 2D angles**, not a 3D mesh or continuous rotation. Creative edits can change garment details. Protected-background edits preserve original subject pixels only where the segmentation mask is opaque; edges and scene lighting need review. Local composition fixes graphic coordinates in its exported PNG; subsequent AI edits can change them.
- AI tech packs are **drafts**; never measured or approved manufacturing instructions. Verify every measurement, composition and construction detail with a sample and manufacturer.
- The inspiration library contains four original vector studies, not paid assets or downloadable Procreate brushes.
- Jobs run in the server process. Interrupted jobs are marked failed on restart rather than resubmitted and charged again.
- Media and archived source metadata remain after gallery deletion so existing drafts and editable compositions retain their images/layers. Archived images are hidden from the gallery and rejected as new AI references, but saved compositions can still reopen and save their retained layers. This is not a secure-erasure or user-account deletion workflow.

## Checks

`npm test` covers budget atomicity/cap handling and generation validation. `npm run build` checks the frontend production bundle. See `.github/workflows/ci.yml` for reproducible CI.
