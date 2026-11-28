import test from "node:test";
import assert from "node:assert/strict";
import { setStorageScope, studioStorage, savePrivacy } from "../src/storage.js";

test("turning off guest drafts removes legacy briefs permanently without clearing other accounts", () => {
  const map = new Map([
    ["loom-studio-draft", "private brief"],
    ["bloom-studio-draft", "private brief"],
    ["bloom-techpack-draft-v2", "pack"],
    ["bloom:other:bloom-studio-draft", "other"],
    ["bloom-theme", "dark"],
  ]);
  globalThis.localStorage = {
    get length() {
      return map.size;
    },
    key(i) {
      return [...map.keys()][i];
    },
    getItem(k) {
      return map.get(k) ?? null;
    },
    setItem(k, v) {
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
  setStorageScope("guest");
  savePrivacy({ drafts: false, theme: true });
  savePrivacy({ drafts: true, theme: true });
  assert.equal(studioStorage.getItem("loom-studio-draft"), null);
  assert.equal(studioStorage.getItem("bloom-studio-draft"), null);
  assert.equal(studioStorage.getItem("bloom-techpack-draft-v2"), null);
  assert.equal(map.get("bloom:other:bloom-studio-draft"), "other");
  assert.equal(studioStorage.getItem("bloom-theme"), "dark");
  delete globalThis.localStorage;
});
