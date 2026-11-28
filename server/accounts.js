import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { parse, serialize } from "cookie";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import { workspaceMediaUrls } from "./media.js";
import { OWNED_TABLES } from "./store.js";

const derive = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(12, "Use at least 12 characters.").max(200);
const credentials = z.object({ email, password });
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const publicUser = (row) =>
  row
    ? {
        id: row.id,
        email: row.email,
        name: row.name,
        createdAt: row.created_at,
      }
    : null;
async function hashPassword(value) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(value, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `${salt}:${key.toString("hex")}`;
}
async function matches(value, encoded) {
  const [salt, expected] = encoded.split(":");
  const actual = await derive(value, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}

export function installAccounts(app, { db, ledger, store, dataDir }) {
  const { all, get, put, del, owner, withOwner, transaction } = store;
  db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password_hash TEXT NOT NULL,recovery_hash TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires_at INTEGER NOT NULL,created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);`);
  store.validateOwners(
    (id) => !!db.prepare("SELECT id FROM accounts WHERE id=?").get(id),
  );
  const pendingRequests = new Map();
  const attempts = new Map();
  const limit = (req) => {
    const now = Date.now();
    for (const [key, value] of attempts)
      if (value.until < now) attempts.delete(key);
    const key = req.ip;
    const value = attempts.get(key) || { count: 0, until: now + 15 * 60000 };
    if (++value.count > 30)
      fail(429, "Too many account attempts. Try again in 15 minutes.");
    attempts.set(key, value);
  };
  const cookieOptions = (req) => ({
    httpOnly: true,
    sameSite: "lax",
    secure:
      process.env.COOKIE_SECURE === "1" ||
      req.secure ||
      req.headers["x-forwarded-proto"]?.split(",")[0] === "https",
    path: "/",
  });
  const issue = (req, res, id, expectedPasswordHash) => {
    const token = randomBytes(32).toString("base64url");
    db.prepare("DELETE FROM sessions WHERE expires_at<?").run(Date.now());
    const result = db
      .prepare(
        "INSERT INTO sessions SELECT ?,id,?,? FROM accounts WHERE id=? AND password_hash=?",
      )
      .run(
        digest(token),
        Date.now() + 7 * 86400000,
        new Date().toISOString(),
        id,
        expectedPasswordHash,
      );
    if (result.changes !== 1) fail(401, "Credentials changed. Sign in again.");
    res.setHeader(
      "Set-Cookie",
      serialize("bloom_session", token, {
        ...cookieOptions(req),
        maxAge: 7 * 86400,
      }),
    );
  };
  const clear = (req, res) =>
    res.setHeader(
      "Set-Cookie",
      serialize("bloom_session", "", { ...cookieOptions(req), maxAge: 0 }),
    );
  const required = (req) => {
    if (!req.account) fail(401, "Sign in to manage a private account.");
    return req.account;
  };
  const verify = async (req) => {
    limit(req);
    const user = required(req);
    const current = z.string().max(200).parse(req.body.currentPassword);
    const row = db.prepare("SELECT * FROM accounts WHERE id=?").get(user.id);
    if (!(await matches(current, row.password_hash)))
      fail(403, "Current password is incorrect.");
    return row;
  };
  app.use((req, res, next) => {
    const token = parse(req.headers.cookie || "").bloom_session;
    const hash = token && token.length < 200 ? digest(token) : "";
    const row = db
      .prepare(
        "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
      )
      .get(hash, Date.now());
    req.account = publicUser(row);
    req.sessionHash = hash;
    const expectedWorkspace = req.headers["x-bloom-workspace"];
    if (
      expectedWorkspace &&
      expectedWorkspace !== (row?.id || "guest") &&
      ![
        "/api/account/signup",
        "/api/account/login",
        "/api/account/recover",
        "/api/account/logout",
      ].includes(req.path)
    )
      return res.status(409).json({
        error: "Your workspace changed. Reload before continuing.",
        code: "workspace_changed",
      });
    if (token && !row) {
      clear(req, res);
      if (
        req.method !== "GET" &&
        ![
          "/api/account/signup",
          "/api/account/login",
          "/api/account/recover",
          "/api/account/logout",
        ].includes(req.path)
      )
        return res
          .status(401)
          .json({ error: "Your session ended. Reload and sign in again." });
    }
    if (row && req.method !== "GET") {
      pendingRequests.set(row.id, (pendingRequests.get(row.id) || 0) + 1);
      let finished = false;
      const release = () => {
        if (finished) return;
        finished = true;
        const count = (pendingRequests.get(row.id) || 1) - 1;
        if (count) pendingRequests.set(row.id, count);
        else pendingRequests.delete(row.id);
      };
      res.once("finish", release);
      res.once("close", release);
    }
    withOwner(row?.id || "guest", next);
  });
  app.get("/api/account", (req, res) =>
    res.json({
      user: req.account,
      workspace: req.account ? "private" : "shared",
    }),
  );
  app.post("/api/account/signup", async (req, res) => {
    limit(req);
    const body = credentials
      .extend({ name: z.string().trim().min(1).max(100) })
      .parse(req.body);
    if (db.prepare("SELECT id FROM accounts WHERE email=?").get(body.email))
      fail(
        409,
        "This email is already registered. Sign in or use your recovery code.",
      );
    const id = randomUUID(),
      recoveryCode = randomBytes(24).toString("base64url");
    const encoded = await hashPassword(body.password);
    // Recheck uniqueness after the asynchronous password derivation.
    if (db.prepare("SELECT id FROM accounts WHERE email=?").get(body.email))
      fail(409, "This email is already registered.");
    transaction(() => {
      db.prepare("INSERT INTO accounts VALUES (?,?,?,?,?,?)").run(
        id,
        body.email,
        body.name,
        encoded,
        digest(recoveryCode),
        new Date().toISOString(),
      );
      withOwner(id, () =>
        put("settings", {
          id: "profile",
          name: body.name,
          brand: "My Bloom studio",
          notes: "",
        }),
      );
    });
    issue(req, res, id, encoded);
    res.status(201).json({
      user: publicUser(db.prepare("SELECT * FROM accounts WHERE id=?").get(id)),
      recoveryCode,
    });
  });
  app.post("/api/account/login", async (req, res) => {
    limit(req);
    const body = credentials.parse(req.body);
    const row = db
      .prepare("SELECT * FROM accounts WHERE email=?")
      .get(body.email);
    if (!row || !(await matches(body.password, row.password_hash)))
      fail(401, "Email or password is incorrect.");
    issue(req, res, row.id, row.password_hash);
    res.json({ user: publicUser(row) });
  });
  app.post("/api/account/logout", (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token_hash=?").run(req.sessionHash);
    clear(req, res);
    res.json({ ok: true });
  });
  app.post("/api/account/recover", async (req, res) => {
    limit(req);
    const body = z
      .object({ email, recoveryCode: z.string().min(20).max(100), password })
      .parse(req.body);
    const row = db
      .prepare("SELECT * FROM accounts WHERE email=?")
      .get(body.email);
    if (
      !row ||
      !timingSafeEqual(
        Buffer.from(row.recovery_hash, "hex"),
        Buffer.from(digest(body.recoveryCode.trim()), "hex"),
      )
    )
      fail(403, "Email or recovery code is incorrect.");
    const encoded = await hashPassword(body.password),
      recoveryCode = randomBytes(24).toString("base64url");
    transaction(() => {
      // Only one concurrent request may redeem a recovery code.
      const result = db
        .prepare(
          "UPDATE accounts SET password_hash=?,recovery_hash=? WHERE id=? AND recovery_hash=?",
        )
        .run(encoded, digest(recoveryCode), row.id, row.recovery_hash);
      if (result.changes !== 1)
        fail(409, "This recovery code has already been used.");
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(row.id);
    });
    issue(req, res, row.id, encoded);
    res.json({ recoveryCode });
  });
  app.get("/api/account/sessions", (req, res) => {
    const user = required(req);
    res.json(
      db
        .prepare(
          "SELECT token_hash,created_at,expires_at FROM sessions WHERE user_id=? AND expires_at>?",
        )
        .all(user.id, Date.now())
        .map((row) => ({
          current: row.token_hash === req.sessionHash,
          createdAt: row.created_at,
          expiresAt: row.expires_at,
        })),
    );
  });
  app.post("/api/account/security", async (req, res) => {
    const row = await verify(req);
    const body = z
      .object({
        password: password.optional(),
        revokeOthers: z.boolean().optional(),
        rotateRecovery: z.boolean().optional(),
        currentPassword: z.string(),
      })
      .parse(req.body);
    const encoded = body.password
      ? await hashPassword(body.password)
      : row.password_hash;
    const recoveryCode = body.rotateRecovery
      ? randomBytes(24).toString("base64url")
      : undefined;
    transaction(() => {
      const result = db
        .prepare(
          "UPDATE accounts SET password_hash=?,recovery_hash=? WHERE id=? AND password_hash=? AND recovery_hash=?",
        )
        .run(
          encoded,
          recoveryCode ? digest(recoveryCode) : row.recovery_hash,
          row.id,
          row.password_hash,
          row.recovery_hash,
        );
      if (result.changes !== 1)
        fail(409, "Security settings changed. Sign in again.");
      if (body.password || body.revokeOthers)
        db.prepare(
          "DELETE FROM sessions WHERE user_id=? AND token_hash<>?",
        ).run(row.id, req.sessionHash);
    });
    res.json({ ok: true, recoveryCode });
  });
  app.get("/api/account/export", (req, res) => {
    const user = required(req);
    res.attachment("bloom-account.json").json({
      account: user,
      exportedAt: new Date().toISOString(),
      ...Object.fromEntries(
        OWNED_TABLES.filter((t) => t !== "shares").map((t) => [t, all(t)]),
      ),
    });
  });
  app.delete("/api/account", async (req, res) => {
    const row = await verify(req);
    if (req.body.confirm !== "DELETE")
      fail(400, "Type DELETE to confirm account deletion.");
    if (
      (pendingRequests.get(row.id) || 0) > 1 ||
      all("jobs").some((j) => ["queued", "running"].includes(j.status))
    )
      fail(
        409,
        "Wait for pending saves, uploads or AI requests before deleting the account.",
      );
    const files = [...workspaceMediaUrls(all("assets"), all("packs"))].map(
      (url) => path.join(dataDir, "media", path.basename(url)),
    );
    transaction(() => {
      if (
        db.prepare("SELECT password_hash FROM accounts WHERE id=?").get(row.id)
          ?.password_hash !== row.password_hash
      )
        fail(409, "Account security changed. Sign in again.");
      for (const table of OWNED_TABLES)
        for (const record of all(table)) del(table, record.id);
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(row.id);
      db.prepare("DELETE FROM accounts WHERE id=?").run(row.id);
    });
    ledger
      .prepare("UPDATE usage SET owner_id='deleted' WHERE owner_id=?")
      .run(row.id);
    for (const file of files) fs.rmSync(file, { force: true });
    clear(req, res);
    res.json({ ok: true });
  });
  return { publicUser };
}
