# Bloom interface

Before using UI SDK, follow the installed `ui-sdk` skill and read
`node_modules/@ui-sdk/react/docs/llms.txt`, then the component pages you use.
For a new primitive, search `docs/core.md` by heading and read `docs/rendering.md`.

Before using AI SDK, follow `.claude/skills/ai-sdk/SKILL.md` and its installed,
version-matched documentation. UI SDK and AI SDK are separate libraries; Bloom uses both.

Run `npm test`, `npm run typecheck`, and `npm run build`. Provider calls must not
run in tests or CI. Keep existing provider reservations, model choice, scoped API
headers, and the canonical external SQLite ledger unchanged during UI work.
