import { APPROVED_TEST_BUDGETS } from "../models.js";

// Owner-approved replacement for the original combined allowance. The cutoff
// is written ONCE in the canonical ledger, not recomputed on app/QA restarts.
const RESET_KEY = "provider-test-allowances-v1";
export function createProviderBudgets(db, env = process.env) {
  const limits = {};
  for (const [provider, maximum] of Object.entries(APPROVED_TEST_BUDGETS)) {
    const name =
      provider === "anthropic" ? "ANTHROPIC_BUDGET_USD" : "FAL_BUDGET_USD";
    const value =
      env[name] == null || env[name] === "" ? maximum : Number(env[name]);
    if (!Number.isFinite(value) || value < 0 || value > maximum)
      throw new Error(
        `${name} must be between 0 and ${maximum}; raising the approved allowance needs owner permission.`,
      );
    limits[provider] = value;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL)",
    );
    const columns = db
      .prepare("PRAGMA table_info(usage)")
      .all()
      .map((c) => c.name);
    if (!columns.includes("owner_id"))
      db.exec(
        "ALTER TABLE usage ADD COLUMN owner_id TEXT NOT NULL DEFAULT 'guest'",
      );
    if (!columns.includes("provider"))
      db.exec(
        "ALTER TABLE usage ADD COLUMN provider TEXT NOT NULL DEFAULT 'legacy'",
      );
    db.exec(
      "CREATE TABLE IF NOT EXISTS provider_test_budgets(reset_key TEXT PRIMARY KEY,start_usage_id INTEGER NOT NULL,created_at TEXT NOT NULL)",
    );
    db.prepare(
      "INSERT OR IGNORE INTO provider_test_budgets(reset_key,start_usage_id,created_at) SELECT ?,COALESCE(MAX(id),0),? FROM usage",
    ).run(RESET_KEY, new Date().toISOString());
    // Old app/QA processes cannot continue making unclassified paid calls after
    // cutover. A legacy writer fails at reservation, BEFORE provider submission.
    db.exec(`CREATE TRIGGER IF NOT EXISTS require_usage_provider BEFORE INSERT ON usage
      WHEN NEW.provider NOT IN ('anthropic','fal')
      BEGIN SELECT RAISE(ABORT,'Upgrade this budget writer before submitting paid requests.'); END`);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  const window = db
    .prepare("SELECT * FROM provider_test_budgets WHERE reset_key=?")
    .get(RESET_KEY);
  const used = (provider) =>
    db
      .prepare(
        "SELECT COALESCE(SUM(amount),0) AS total FROM usage WHERE id>? AND provider=?",
      )
      .get(window.start_usage_id, provider).total;
  function reserve(provider, amount, ownerId = "guest") {
    if (!(provider in limits) || !Number.isFinite(amount) || amount <= 0)
      throw new Error("Invalid provider reservation.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const reserved = used(provider);
      if (reserved + amount > limits[provider] + 1e-8)
        throw Object.assign(
          new Error(
            `${provider === "anthropic" ? "Anthropic" : "fal.ai"} test budget reached. Ask the owner before increasing this allowance.`,
          ),
          { status: 402, publicMessage: true },
        );
      db.prepare(
        "INSERT INTO usage(amount,created_at,owner_id,provider) VALUES(?,?,?,?)",
      ).run(amount, new Date().toISOString(), ownerId, provider);
      db.exec("COMMIT");
      return reserved + amount;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function summary() {
    const providers = Object.fromEntries(
      Object.entries(limits).map(([provider, limit]) => [
        provider,
        { limit, reserved: used(provider) },
      ]),
    );
    return {
      limit: Object.values(limits).reduce((a, b) => a + b, 0),
      reserved: Object.values(providers).reduce(
        (sum, p) => sum + p.reserved,
        0,
      ),
      providers,
      resetAt: window.created_at,
      historicalReserved: db
        .prepare(
          "SELECT COALESCE(SUM(amount),0) AS total FROM usage WHERE id<=?",
        )
        .get(window.start_usage_id).total,
    };
  }
  return { reserve, summary };
}
