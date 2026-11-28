import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { scryptSync } from "node:crypto";
import { createStore } from "./store.js";
import { installAccounts } from "./accounts.js";

function harness() {
  const db = new DatabaseSync(":memory:"),
    routes = new Map();
  let middleware;
  const app = {
    use(fn) {
      middleware = fn;
    },
    get() {},
    delete() {},
    post(path, fn) {
      routes.set(path, fn);
    },
  };
  installAccounts(app, {
    db,
    ledger: db,
    store: createStore(db),
    dataDir: "/unused",
  });
  return { db, routes, middleware };
}

test("a password retired while scrypt is pending cannot issue a new session", async () => {
  const { db, routes } = harness(),
    salt = "fixture-salt",
    password = "test-password-only";
  const hash =
    salt +
    ":" +
    scryptSync(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    }).toString("hex");
  db.prepare("INSERT INTO accounts VALUES (?,?,?,?,?,?)").run(
    "user",
    "user@example.test",
    "Test",
    hash,
    "recovery",
    "now",
  );
  const pending = routes.get("/api/account/login")(
    {
      body: { email: "user@example.test", password },
      headers: {},
      ip: "local",
    },
    {},
  );
  db.prepare("UPDATE accounts SET password_hash=? WHERE id=?").run(
    "retired",
    "user",
  );
  await assert.rejects(pending, (error) => error.status === 401);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions").get().n, 0);
  db.close();
});

test("a private tab cannot write to guest after another tab cleared its cookie", () => {
  const { db, middleware } = harness();
  const response = {
    status(n) {
      this.statusCode = n;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let next = false;
  middleware(
    {
      headers: { "x-bloom-workspace": "previous-account" },
      method: "POST",
      path: "/api/profile",
    },
    response,
    () => {
      next = true;
    },
  );
  assert.equal(next, false);
  assert.equal(response.statusCode, 409);
  assert.equal(response.body.code, "workspace_changed");
  db.close();
});
