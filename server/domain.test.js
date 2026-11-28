import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { reserveBudget, generationSchema } from "./domain.js";
test("budget rejects the operation before crossing the cap and keeps its prior ledger", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE usage(amount REAL,created_at TEXT)");
  reserveBudget(db, 4.95, 5);
  assert.throws(() => reserveBudget(db, 0.1, 5), /budget reached/);
  assert.equal(
    db.prepare("SELECT SUM(amount) AS total FROM usage").get().total,
    4.95,
  );
  reserveBudget(db, 0.05, 5);
  assert.throws(() => reserveBudget(db, 0.01, 5), /budget reached/);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS count FROM usage").get().count,
    2,
  );
  db.close();
});
test("generation rejects arbitrary model paths, excess images, and oversized prompts", () => {
  const base = { mode: "mockup", prompt: "An olive utility jacket" };
  assert.equal(generationSchema.parse(base).count, 1);
  for (const patch of [
    { count: 5 },
    { count: -1 },
    { mode: "arbitrary/model" },
    { prompt: "x".repeat(2501) },
    { prompt: "short" },
  ])
    assert.equal(
      generationSchema.safeParse({ ...base, ...patch }).success,
      false,
    );
});
