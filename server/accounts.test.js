import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { unzipSync, strFromU8 } from "fflate";
import { createProviderBudgets } from "./budgets.js";

test("private workspaces, resource handoffs, sharing and account recovery preserve isolation and one ledger", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-accounts-test-"));
  const ledgerPath = path.join(dir, "shared-ledger.sqlite");
  const ledger = new DatabaseSync(ledgerPath);
  ledger.exec(
    "CREATE TABLE usage(id INTEGER PRIMARY KEY,amount REAL NOT NULL,created_at TEXT NOT NULL,owner_id TEXT NOT NULL DEFAULT 'guest'); INSERT INTO usage(amount,created_at) VALUES(3.3,'2026-01-01')",
  );
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: path.resolve(import.meta.dirname, ".."),
    env: {
      ...process.env,
      DATA_DIR: path.join(dir, "private-data"),
      USAGE_DB: ledgerPath,
      PORT: String(port),
      FAL_KEY: "",
      ANTHROPIC_API_KEY: "",
      COOKIE_SECURE: "0",
    },
    stdio: "ignore",
  });
  const exited = once(child, "exit");
  t.after(async () => {
    child.kill();
    await exited;
    ledger.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const browser = () => ({
    cookie: "",
    async request(url, method = "GET", body, headers = {}) {
      const response = await fetch(`http://127.0.0.1:${port}/api${url}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(this.cookie ? { Cookie: this.cookie } : {}),
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.headers.get("set-cookie"))
        this.cookie = response.headers.get("set-cookie").split(";")[0];
      return response;
    },
    async state() {
      return (await this.request("/state")).json();
    },
  });
  const guest = browser(),
    a = browser(),
    b = browser();
  for (let i = 0; i < 100; i++) {
    try {
      if ((await guest.request("/state")).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  assert.equal((await guest.state()).budget.reserved, 0);
  assert.equal((await guest.state()).budget.historicalReserved, 3.3);
  assert.equal((await guest.state()).budget.limit, 15);
  const password = "test-only-account-password";
  const signup = async (client, email) => {
    const response = await client.request("/account/signup", "POST", {
      name: email.split("@")[0],
      email,
      password,
    });
    assert.equal(response.status, 201);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/);
    assert.match(response.headers.get("set-cookie"), /SameSite=Lax/);
    return response.json();
  };
  const userA = await signup(a, "a@example.test"),
    userB = await signup(b, "b@example.test");
  let source, collection, share, pack;
  await t.test(
    "resources, settings, collections and media belong only to their account",
    async () => {
      source = await (await a.request("/library/cad-1/use", "POST", {})).json();
      assert.equal((await a.state()).assets.length, 1);
      assert.equal((await b.state()).assets.length, 0);
      assert.equal((await guest.state()).assets.length, 0);
      const media = (cookie) =>
        fetch(`http://127.0.0.1:${port}${source.url}`, {
          headers: cookie ? { Cookie: cookie } : {},
        });
      assert.equal((await media(a.cookie)).status, 200);
      assert.equal((await media(b.cookie)).status, 404);
      assert.equal((await media("")).status, 404);
      assert.equal(
        (await b.request(`/assets/${source.id}`, "PATCH", { favorite: true }))
          .status,
        404,
      );
      assert.equal(
        (
          await b.request("/techpacks/local", "POST", {
            assetIds: [source.id],
            title: "Foreign",
            pages: ["Overview"],
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await a.request("/profile", "POST", {
            name: "A",
            brand: "Private A",
            notes: "Private notes",
            business: "A business",
            logoAssetId: source.id,
          })
        ).status,
        200,
      );
      assert.notEqual((await b.state()).profile.brand, "Private A");
      collection = await (
        await a.request("/collections", "POST", { name: "First capsule" })
      ).json();
      assert.equal(
        (
          await b.request(`/collections/${collection.id}`, "PATCH", {
            name: "Unauthorized",
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await a.request("/assets/bulk", "POST", {
            ids: [source.id],
            action: "move",
            collectionId: collection.id,
          })
        ).status,
        200,
      );
      assert.equal((await a.state()).assets[0].collectionId, collection.id);
      assert.equal(
        (
          await a.request("/collections/reorder", "POST", {
            ids: [collection.id],
          })
        ).status,
        200,
      );
    },
  );
  await t.test(
    "history cleanup is owner-scoped and keeps active jobs, saved work and every reservation",
    async () => {
      const fixtures = new DatabaseSync(
        path.join(dir, "private-data", "studio.sqlite"),
      );
      const keys = [];
      try {
        for (const ownerId of [userA.user.id, userB.user.id, "guest"])
          for (const status of ["completed", "failed", "running", "queued"]) {
            const id = `history-${status}`;
            const key = ownerId === "guest" ? id : `${ownerId}:${id}`;
            keys.push(key);
            fixtures.prepare("INSERT INTO jobs(id,body) VALUES(?,?)").run(
              key,
              JSON.stringify({
                id,
                ownerId,
                status,
                prompt: "History fixture",
                mode: "mockup",
                createdAt: "2026-01-01",
              }),
            );
          }
        const before = await a.state();
        const reservations = ledger
          .prepare("SELECT * FROM usage ORDER BY id")
          .all();
        assert.deepEqual(await (await a.request("/history", "DELETE")).json(), {
          cleared: 2,
        });
        const after = await a.state();
        assert.deepEqual(after.jobs.map((j) => j.status).sort(), [
          "queued",
          "running",
        ]);
        for (const key of [
          "assets",
          "packs",
          "collections",
          "orders",
          "budget",
        ])
          assert.deepEqual(after[key], before[key]);
        assert.equal((await b.state()).jobs.length, 4);
        assert.equal((await guest.state()).jobs.length, 4);
        assert.deepEqual(
          ledger.prepare("SELECT * FROM usage ORDER BY id").all(),
          reservations,
        );
        assert.deepEqual(await (await a.request("/history", "DELETE")).json(), {
          cleared: 0,
        });
      } finally {
        for (const key of keys)
          fixtures.prepare("DELETE FROM jobs WHERE id=?").run(key);
        fixtures.close();
      }
    },
  );
  await t.test(
    "bulk validation is atomic; downloads and free resource receipts never reserve spend",
    async () => {
      const other = await (
        await b.request("/library/fabric-1/use", "POST", {})
      ).json();
      assert.equal(
        (
          await a.request("/assets/bulk", "POST", {
            ids: [source.id, other.id],
            action: "favorite",
          })
        ).status,
        404,
      );
      assert.ok(!(await a.state()).assets[0].favorite);
      assert.equal(
        (
          await a.request("/assets/bulk", "POST", {
            ids: [source.id],
            action: "favorite",
          })
        ).status,
        200,
      );
      assert.equal(
        (await a.request(`/assets/download?ids=${source.id}`)).status,
        200,
      );
      assert.equal(
        (await b.request(`/assets/download?ids=${source.id}`)).status,
        404,
      );
      const first = await (
        await a.request("/library/brushes-1/acquire", "POST", {})
      ).json();
      const again = await (
        await a.request("/library/brushes-1/acquire", "POST", {})
      ).json();
      assert.equal(first.id, again.id);
      assert.equal(first.amount, 0);
      const zip = await a.request("/library/brushes-1/download");
      assert.equal(zip.status, 200);
      assert.equal(zip.headers.get("content-type"), "application/zip");
      await a.request("/library/favorites", "POST", {
        id: "cad-1",
        favorite: true,
      });
      assert.deepEqual((await (await a.request("/library")).json()).favorites, [
        "cad-1",
      ]);
      assert.deepEqual(
        (await (await b.request("/library")).json()).favorites,
        [],
      );
      assert.equal((await a.state()).budget.reserved, 0);
    },
  );
  await t.test(
    "Pexels photos download uncropped and import as private, credited avatars without provider spend",
    async () => {
      const before = await a.state();
      const usage = ledger.prepare("SELECT * FROM usage ORDER BY id").all();
      const library = await (await a.request("/library")).json();
      const photos = library.items.filter((item) => item.photoId);
      assert.equal(photos.length, 8);
      for (const photo of photos) {
        assert.equal(photo.category, "avatar");
        assert.equal(photo.mode, "avatar");
        assert.equal(photo.studioMode, "mockup");
        assert.equal(photo.referenceRole, "avatar");
        assert.equal(photo.license, "Pexels License");
        const preview = await a.request(`/library/${photo.id}/image`);
        assert.equal(preview.status, 200);
        assert.equal(preview.headers.get("content-type"), "image/jpeg");
        const bytes = Buffer.from(await preview.arrayBuffer());
        assert.equal(
          createHash("sha256").update(bytes).digest("hex"),
          photo.sha256,
        );
        const metadata = await sharp(bytes).metadata();
        assert.equal(metadata.width, photo.width);
        assert.equal(metadata.height, photo.height);
        assert.equal(Math.max(metadata.width, metadata.height), 2048);
        assert.ok(
          Math.abs(
            photo.width / photo.height -
              photo.originalWidth / photo.originalHeight,
          ) < 0.001,
        );
        // A global SVG preference must not mislabel or vectorize a photograph.
        const download = await a.request(
          `/library/${photo.id}/download?format=svg`,
        );
        assert.equal(download.status, 200);
        assert.equal(download.headers.get("content-type"), "image/jpeg");
        assert.ok(
          download.headers.get("content-disposition").includes(photo.file),
        );
        assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes);
        const response = await a.request(
          `/library/${photo.id}/use`,
          "POST",
          {},
        );
        assert.equal(response.status, 201);
        const imported = await response.json();
        assert.equal(imported.kind, "avatar");
        assert.equal(imported.mode, "avatar");
        assert.equal(imported.libraryId, photo.id);
        assert.equal(imported.sourceUrl, photo.sourceUrl);
        assert.equal(imported.photographer, photo.photographer);
        assert.equal(imported.licenseUrl, photo.licenseUrl);
        const media = (cookie) =>
          fetch(`http://127.0.0.1:${port}${imported.url}`, {
            headers: cookie ? { Cookie: cookie } : {},
          });
        assert.equal((await media(b.cookie)).status, 404);
        assert.equal((await media("")).status, 404);
        const saved = await media(a.cookie);
        assert.equal(saved.status, 200);
        const savedImage = await sharp(
          Buffer.from(await saved.arrayBuffer()),
        ).metadata();
        assert.equal(savedImage.format, "png");
        assert.equal(savedImage.width, photo.width);
        assert.equal(savedImage.height, photo.height);
        const zip = await a.request(`/assets/download?ids=${imported.id}`);
        assert.equal(zip.status, 200);
        const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
        const exported = JSON.parse(strFromU8(files["manifest.json"]))[0];
        assert.equal(exported.sourceUrl, photo.sourceUrl);
        assert.equal(exported.photographer, photo.photographer);
        assert.equal(exported.license, photo.license);
      }
      assert.equal(
        (await a.request("/library/pexels-missing/image")).status,
        404,
      );
      const after = await a.state();
      assert.equal(after.assets.length, before.assets.length + photos.length);
      assert.deepEqual(after.jobs, before.jobs);
      assert.deepEqual(after.budget, before.budget);
      assert.deepEqual(
        ledger.prepare("SELECT * FROM usage ORDER BY id").all(),
        usage,
      );
    },
  );
  await t.test(
    "read-only snapshots allow only selected media and are revocable",
    async () => {
      share = await (
        await a.request("/shares", "POST", { type: "asset", id: source.id })
      ).json();
      const view = await (await b.request(`/shares/${share.token}`)).json();
      assert.equal(view.title, source.title);
      assert.ok(!JSON.stringify(view).includes("Private notes"));
      const image = await fetch(
        `http://127.0.0.1:${port}${view.images[0].url}`,
      );
      assert.equal(image.status, 200);
      assert.equal(
        (await b.request(`/shares/${share.token}/media/unknown`)).status,
        404,
      );
      assert.equal(
        (await b.request(`/shares/${share.id}/revoke`, "POST", {})).status,
        404,
      );
      await a.request(`/shares/${share.id}/revoke`, "POST", {});
      assert.equal((await guest.request(`/shares/${share.token}`)).status, 404);
      assert.equal(
        (await fetch(`http://127.0.0.1:${port}${view.images[0].url}`)).status,
        404,
      );
      pack = await (
        await a.request("/techpacks/local", "POST", {
          assetIds: [source.id],
          title: "Private jacket",
          pages: ["Overview", "Bill of materials"],
          notes: "Confidential factory address",
        })
      ).json();
      const packShare = await (
        await a.request("/shares", "POST", { type: "pack", id: pack.id })
      ).json();
      const sharedPack = await (
        await guest.request(`/shares/${packShare.token}`)
      ).json();
      assert.equal(sharedPack.sections.length, 2);
      assert.ok(
        !JSON.stringify(sharedPack).includes("Confidential factory address"),
      );
      await a.request("/assets/bulk", "POST", {
        ids: [source.id],
        action: "archive",
      });
      assert.equal(
        (await guest.request(`/shares/${packShare.token}`)).status,
        200,
      );
      assert.equal((await a.state()).packs.length, 1);
      assert.equal((await b.state()).packs.length, 0);
      share = packShare;
    },
  );
  await t.test(
    "plan selection and local feedback are explicit non-payment records",
    async () => {
      assert.equal(
        (
          await a.request("/plans/preference", "POST", {
            plan: "studio",
            period: "yearly",
          })
        ).status,
        200,
      );
      const billing = await (await a.request("/billing")).json();
      assert.equal(billing.preference.plan, "studio");
      assert.equal(billing.paymentsConnected, false);
      assert.deepEqual(billing.invoices, []);
      assert.notEqual(
        (await (await b.request("/billing")).json()).preference.plan,
        "studio",
      );
      await a.request("/feedback", "POST", {
        type: "contact",
        subject: "A question",
        message: "Please clarify the export format",
      });
      assert.equal((await a.state()).feedback.length, 1);
      assert.equal((await b.state()).feedback.length, 0);
      const exported = await (await a.request("/account/export")).json();
      assert.equal(exported.account.email, "a@example.test");
      assert.ok(!JSON.stringify(exported).includes("password_hash"));
      assert.ok(!JSON.stringify(exported).includes(userA.recoveryCode));
      assert.equal(
        (
          await a.request("/profile", "POST", {
            name: "A",
            brand: "A",
            notes: "",
            website: "javascript:alert(1)",
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await a.request(
            "/profile",
            "POST",
            { name: "A", brand: "A", notes: "" },
            { Origin: "https://untrusted.example" },
          )
        ).status,
        403,
      );
    },
  );
  await t.test(
    "recovery codes are single-use and revoke old sessions; password changes revoke other sessions",
    async () => {
      const recovered = browser();
      const result = await recovered.request("/account/recover", "POST", {
        email: "a@example.test",
        recoveryCode: userA.recoveryCode,
        password: "new-test-only-password",
      });
      assert.equal(result.status, 200);
      assert.ok((await result.json()).recoveryCode);
      assert.equal((await a.state()).account, null);
      assert.equal(
        (
          await a.request("/account/recover", "POST", {
            email: "a@example.test",
            recoveryCode: userA.recoveryCode,
            password,
          })
        ).status,
        403,
      );
      const second = browser();
      assert.equal(
        (
          await second.request("/account/login", "POST", {
            email: "a@example.test",
            password: "new-test-only-password",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await recovered.request("/account/security", "POST", {
            currentPassword: "new-test-only-password",
            password,
          })
        ).status,
        200,
      );
      assert.equal((await second.state()).account, null);
      assert.equal((await recovered.state()).account.id, userA.user.id);
      a.cookie = recovered.cookie;
    },
  );
  await t.test(
    "all accounts and isolated app data share each provider's hard cap",
    async () => {
      const budgets = createProviderBudgets(ledger, {});
      budgets.reserve("anthropic", 1, userA.user.id);
      budgets.reserve("anthropic", 9, userB.user.id);
      assert.throws(
        () => budgets.reserve("anthropic", 0.01, userB.user.id),
        /budget reached/,
      );
      budgets.reserve("fal", 5, userB.user.id);
      assert.throws(
        () => budgets.reserve("fal", 0.01, userA.user.id),
        /budget reached/,
      );
      assert.equal((await a.state()).budget.reserved, 15);
      assert.equal((await b.state()).budget.reserved, 15);
      assert.equal((await guest.state()).budget.reserved, 15);
    },
  );
  await t.test(
    "deletion removes private data, sessions, files and shared snapshots without refunding the cap",
    async () => {
      assert.equal(
        (
          await a.request("/account", "DELETE", {
            currentPassword: password,
            confirm: "wrong",
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await a.request("/account", "DELETE", {
            currentPassword: password,
            confirm: "DELETE",
          })
        ).status,
        200,
      );
      assert.equal((await a.state()).account, null);
      assert.equal((await guest.request(`/shares/${share.token}`)).status, 404);
      assert.equal(
        fs.existsSync(
          path.join(dir, "private-data", "media", path.basename(source.url)),
        ),
        false,
      );
      assert.equal((await b.state()).account.id, userB.user.id);
      assert.equal((await b.state()).budget.reserved, 15);
      assert.equal(
        (
          await guest.request("/account/login", "POST", {
            email: "a@example.test",
            password,
          })
        ).status,
        401,
      );
    },
  );
});
