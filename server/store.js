import { AsyncLocalStorage } from "node:async_hooks";

export const OWNED_TABLES = [
  "assets",
  "jobs",
  "settings",
  "collections",
  "packs",
  "reports",
  "orders",
  "feedback",
  "shares",
];

// Existing records remain in the explicitly shared guest studio. New accounts
// receive independent namespaces; signing up never claims somebody else's data.
export function createStore(db) {
  const context = new AsyncLocalStorage();
  const owner = () => context.getStore() || "guest";
  const withOwner = (id, fn) => context.run(id, fn);
  let ownerExists = () => true;
  const validateOwners = (fn) => {
    ownerExists = fn;
  };
  for (const table of OWNED_TABLES)
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${table}(id TEXT PRIMARY KEY,body TEXT NOT NULL)`,
    );
  const check = (table) => {
    if (!OWNED_TABLES.includes(table)) throw new Error("Unknown data table");
    return table;
  };
  const key = (id) => (owner() === "guest" ? id : `${owner()}:${id}`);
  const raw = (table) =>
    db
      .prepare(`SELECT body FROM ${check(table)}`)
      .all()
      .map((r) => JSON.parse(r.body));
  const all = (table) =>
    db
      .prepare(
        `SELECT body FROM ${check(table)} WHERE COALESCE(json_extract(body,'$.ownerId'),'guest')=? ORDER BY json_extract(body,'$.createdAt') DESC,rowid DESC`,
      )
      .all(owner())
      .map((r) => JSON.parse(r.body));
  const get = (table, id) => {
    const row = db
      .prepare(`SELECT body FROM ${check(table)} WHERE id=?`)
      .get(key(id));
    const body = row ? JSON.parse(row.body) : null;
    return body && (body.ownerId || "guest") === owner() ? body : null;
  };
  const put = (table, value) => {
    if (owner() !== "guest" && !ownerExists(owner()))
      throw Object.assign(
        new Error("This account no longer exists. Sign in again."),
        { status: 401 },
      );
    const existing = db
      .prepare(`SELECT body FROM ${check(table)} WHERE id=?`)
      .get(key(value.id));
    if (existing && (JSON.parse(existing.body).ownerId || "guest") !== owner())
      throw Object.assign(new Error("Record not found in this workspace."), {
        status: 404,
      });
    const body = { ...value, ownerId: owner() };
    db.prepare(
      `INSERT INTO ${check(table)}(id,body) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body`,
    ).run(key(body.id), JSON.stringify(body));
    return body;
  };
  const del = (table, id) =>
    db
      .prepare(
        `DELETE FROM ${check(table)} WHERE id=? AND COALESCE(json_extract(body,'$.ownerId'),'guest')=?`,
      )
      .run(key(id), owner());
  const transaction = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  };
  return {
    owner,
    withOwner,
    raw,
    all,
    get,
    put,
    del,
    transaction,
    validateOwners,
  };
}
