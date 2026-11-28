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
- Prompt-only images: `microsoft/mai-image-2.7/flash/text-to-image`. Image-guided edits: `microsoft/mai-image-2.7/edit`. One image reference per generation, 1–4 outputs. Each output is a separate single-submit request. Edit references are normalized to a maximum 1024px edge to bound token-based cost.
- Campaign / E-commerce references default to **Protect garment · background only**: BRIA background removal provides a subject mask, MAI 2.7 Edit changes the scene, and Bloom composites the original photograph's RGB pixels inside the mask. The subject, pose and original framing remain fixed; opaque garment interiors are not regenerated. Turn protection off for creative garment/pose edits. Check mask edges, shadows and lighting; automated segmentation is not guaranteed to isolate every detail. Protected outputs retain source dimensions; provider scene edits use source-proportioned dimensions within MAI's 768px minimum-side / 4MP limit.
- The browser keeps the studio's reference ID, mode, prompt and controls across reloads. Saved IDs resolve against the current workspace, so deleted references cannot be submitted.
- Original concept library, uploads, persistent asset gallery, favorites, collections, search and filtering, generation history and errors.
- Side-by-side comparison of the latest two outputs. Brush annotations become an image-guided reference, not a true masked-inpainting operation.
- Claude Haiku 5.5 (`claude-haiku-5-5`) prompt refinement, fashion advice, and vision-assisted draft tech packs with ordered sections, fit, sample size, market and factory notes. Edit the exported copy, download JSON, or Print / PDF.
- Shared brand profile, theme preference, provider status, transparent usage and help.

## Budget

Every paid operation reserves a conservative ceiling in a SQLite transaction before calling a provider. Default and maximum allowance: **$5 for this workspace**. Failed/uncertain requests retain reservations. No automatic retries. Image ceilings are $0.04 per MAI Flash generation, $0.15 per MAI edit, and $0.25 per protected-background output (includes BRIA's fixed $0.018 removal and a source-proportioned MAI edit). MAI bills by text/image tokens, not a flat image fee; these ceilings cover bounded input/output sizes and prompts, not a provider invoice. Claude ceilings are $0.03 per assistant call and $0.10 per tech pack, with a 16k input-token limit and bounded outputs. Spending outside Bloom is not tracked. Raising the code-enforced ceiling requires explicit owner permission. Existing workspace data and reservations survive the rename: keep the same `DATA_DIR`; the browser migrates the old theme/draft keys without clearing them.

## First-version boundaries

- The hosting proxy controls access. All authorized session viewers share the same workspace; no separate email/password accounts, multi-tenancy, password reset, billing, Stripe/Shopify integration or commercial asset marketplace.
- Multi-view is a generated **2D sheet**, not true 360° or 3D. Creative edits can change garment details. Protected-background edits preserve original subject pixels only where the segmentation mask is opaque; edges and scene lighting need review. Exact graphic placement is not guaranteed.
- AI tech packs are **drafts**; never measured or approved manufacturing instructions. Verify every measurement, composition and construction detail with a sample and manufacturer.
- The inspiration library contains four original vector studies, not paid assets or downloadable Procreate brushes.
- Jobs run in the server process. Interrupted jobs are marked failed on restart rather than resubmitted and charged again.
- Media remains on disk after gallery deletion so existing draft exports do not lose their image references. This is not a secure-erasure or user-account deletion workflow.

## Checks

`npm test` covers budget atomicity/cap handling and generation validation. `npm run build` checks the frontend production bundle. See `.github/workflows/ci.yml` for reproducible CI.
