import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createProviderBudgets } from "./budgets.js";
import { canReserve } from "../models.js";

test("approved fresh provider allowances preserve history and remain independent across connections and restarts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-budget-test-"));
  const file = path.join(dir, "ledger.sqlite");
  const first = new DatabaseSync(file);
  first.exec(
    "CREATE TABLE usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL,owner_id TEXT NOT NULL DEFAULT 'guest'); INSERT INTO usage(amount,created_at) VALUES(5.58,'historical')",
  );
  const a = createProviderBudgets(first, {});
  const second = new DatabaseSync(file);
  const b = createProviderBudgets(second, {});
  try {
    assert.equal(a.summary().historicalReserved, 5.58);
    assert.equal(a.summary().reserved, 0);
    assert.deepEqual(a.summary().providers, {
      anthropic: { limit: 10, reserved: 0 },
      fal: { limit: 5, reserved: 0 },
    });
    a.reserve("anthropic", 9.95, "a");
    assert.throws(
      () => b.reserve("anthropic", 0.06, "b"),
      /Anthropic test budget reached/,
    );
    assert.equal(canReserve(b.summary(), "anthropic", 0.06), false);
    assert.equal(canReserve(b.summary(), "fal", 0.06), true);
    b.reserve("fal", 4.95, "b");
    assert.throws(
      () => a.reserve("fal", 0.06, "a"),
      /fal.ai test budget reached/,
    );
    a.reserve("anthropic", 0.05, "a");
    b.reserve("fal", 0.05, "b");
    assert.equal(a.summary().reserved, 15);
    assert.equal(a.summary().historicalReserved, 5.58);
    assert.equal(
      first
        .prepare("SELECT amount,created_at,owner_id FROM usage WHERE id=1")
        .get().amount,
      5.58,
    );
    const again = createProviderBudgets(second, {});
    assert.deepEqual(
      again.summary(),
      a.summary(),
      "Opening another studio or restarting never resets the window",
    );
    assert.throws(
      () =>
        first
          .prepare(
            "INSERT INTO usage(amount,created_at) VALUES(1,'legacy writer')",
          )
          .run(),
      /Upgrade this budget writer/,
    );
    assert.throws(() => a.reserve("anthropic", -1), /Invalid provider/);
    assert.throws(() => a.reserve("unknown", 0.1), /Invalid provider/);
    assert.equal(
      first.prepare("SELECT COUNT(*) AS count FROM usage").get().count,
      5,
    );
  } finally {
    first.close();
    second.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("configuration may lower provider ceilings but cannot exceed the approved amounts", () => {
  for (const env of [
    { ANTHROPIC_BUDGET_USD: "10.01" },
    { FAL_BUDGET_USD: "5.01" },
    { FAL_BUDGET_USD: "-1" },
    { ANTHROPIC_BUDGET_USD: "NaN" },
  ]) {
    const db = new DatabaseSync(":memory:");
    assert.throws(() => createProviderBudgets(db, env), /must be between/);
    db.close();
  }
  const db = new DatabaseSync(":memory:");
  const budgets = createProviderBudgets(db, {
    ANTHROPIC_BUDGET_USD: "0",
    FAL_BUDGET_USD: "1",
  });
  assert.throws(() => budgets.reserve("anthropic", 0.01), /budget reached/);
  budgets.reserve("fal", 1);
  assert.throws(() => budgets.reserve("fal", 0.01), /budget reached/);
  db.close();
});
