import test from "node:test";
import assert from "node:assert/strict";
import { workspaceMediaUrls } from "./media.js";

test("owned derivatives and retained pack sources stay available without trusting text URLs", () => {
  const urls = workspaceMediaUrls(
    [
      {
        url: "/media/sheet.png",
        frames: [{ url: "/media/front.png" }],
        preservation: {
          maskUrl: "/media/mask.png",
          backgroundUrl: "/media/background.png",
        },
        prompt: "/media/other-user.png",
      },
    ],
    [
      {
        assetUrl: "/media/legacy.png",
        sources: [{ url: "/media/source.png" }],
        sections: [
          {
            content: "/media/private.png",
            images: [{ url: "/media/illustration.png" }],
          },
        ],
      },
    ],
  );
  for (const file of [
    "sheet",
    "front",
    "mask",
    "background",
    "legacy",
    "source",
    "illustration",
  ])
    assert.equal(urls.has(`/media/${file}.png`), true);
  assert.equal(urls.has("/media/other-user.png"), false);
  assert.equal(urls.has("/media/private.png"), false);
  assert.equal(workspaceMediaUrls([]).has("/media/front.png"), false);
});
