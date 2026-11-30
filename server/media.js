// Only server-validated media fields confer ownership. Never scan arbitrary text
// or prompts: a user could type another workspace's URL there.
export function workspaceMediaUrls(assets, packs = []) {
  return new Set(
    [
      ...assets.flatMap((a) => [
        a.url,
        a.vectorUrl,
        ...(a.frames || []).map((f) => f.url),
        a.preservation?.maskUrl,
        a.preservation?.backgroundUrl,
      ]),
      ...packs.flatMap((p) => [
        p.assetUrl,
        ...(p.sources || []).map((s) => s.url),
        ...(p.sections || []).flatMap((s) =>
          (s.images || []).map((i) => i.url),
        ),
      ]),
    ].filter(
      (url) =>
        typeof url === "string" && /^\/media\/[a-zA-Z0-9_.-]+$/.test(url),
    ),
  );
}
