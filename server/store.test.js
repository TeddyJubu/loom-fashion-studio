import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "./store.js";

test("guessed physical keys cannot cross guest/private namespaces", () => {
  const db = new DatabaseSync(":memory:"),
    store = createStore(db);
  store.withOwner("private-user", () =>
    store.put("assets", { id: "image", title: "Private" }),
  );
  assert.equal(store.get("assets", "private-user:image"), null);
  assert.equal(store.del("assets", "private-user:image").changes, 0);
  assert.throws(
    () => store.put("assets", { id: "private-user:image", title: "Overwrite" }),
    /not found/,
  );
  store.withOwner("private-user", () =>
    assert.equal(store.get("assets", "image").title, "Private"),
  );
  db.close();
});
