import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

test("workspace API preserves documents and rejects unusable references without provider calls", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bloom-api-test-"));
  fs.mkdirSync(path.join(dir, "media"));
  const image = await sharp({
    create: { width: 32, height: 48, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const db = new DatabaseSync(path.join(dir, "studio.sqlite"));
  db.exec(
    "CREATE TABLE assets(id TEXT PRIMARY KEY,body TEXT NOT NULL); CREATE TABLE packs(id TEXT PRIMARY KEY,body TEXT NOT NULL)",
  );
  for (const [i, id] of ["old", "middle", "new"].entries()) {
    fs.writeFileSync(path.join(dir, "media", `${id}.png`), image);
    db.prepare("INSERT INTO assets VALUES (?,?)").run(
      id,
      JSON.stringify({
        id,
        title: id,
        mode: "mockup",
        url: `/media/${id}.png`,
        createdAt: `2026-01-0${i + 1}T00:00:00Z`,
      }),
    );
  }
  db.prepare("INSERT INTO packs VALUES (?,?)").run(
    "legacy",
    JSON.stringify({
      id: "legacy",
      assetId: "old",
      title: "Draft",
      sections: [],
      createdAt: "2026-01-01T00:00:00Z",
    }),
  );
  db.close();
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: path.resolve(import.meta.dirname, ".."),
    env: {
      ...process.env,
      DATA_DIR: dir,
      PORT: String(port),
      FAL_KEY: "",
      ANTHROPIC_API_KEY: "",
    },
    stdio: "ignore",
  });
  const exited = once(child, "exit");
  t.after(async () => {
    child.kill();
    await exited;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  const request = (url, method = "GET", body) =>
    fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  const state = async () => (await request("/api/state")).json();
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await request("/api/state")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  assert.ok(ready, "server started");
  await t.test(
    "manual tech-pack edits survive SQLite reload without reserving any provider budget",
    async () => {
      const response = await request("/api/techpacks/local", "POST", {
        assetIds: ["middle", "new"],
        title: "Two-view jacket",
        pages: ["Overview", "Size specification", "Bill of materials"],
        garments: [{ id: "g1", assetId: "middle", name: "Jacket" }],
        fit: "Regular",
        market: "EU",
        sampleSize: "M",
        notes: "Verify sleeve seam",
      });
      assert.equal(response.status, 201);
      const pack = await response.json();
      const sections = pack.sections.map((s) =>
        s.title === "Size specification"
          ? { ...s, table: { columns: ["POM", "cm"], rows: [["Chest", "54"]] } }
          : s,
      );
      const saved = await request(`/api/techpacks/${pack.id}`, "PATCH", {
        expectedVersion: pack.version,
        title: pack.title,
        summary: pack.summary,
        garments: pack.garments,
        sections,
      });
      assert.equal(saved.status, 200);
      const persisted = (await state()).packs.find((p) => p.id === pack.id);
      assert.equal(persisted.version, 2);
      assert.equal(persisted.sections[1].table.rows[0][1], "54");
      const disk = new DatabaseSync(path.join(dir, "studio.sqlite"));
      assert.equal(
        JSON.parse(
          disk.prepare("SELECT body FROM packs WHERE id=?").get(pack.id).body,
        ).version,
        2,
      );
      disk.close();
      assert.equal((await state()).budget.reserved, 0);
    },
  );
  await t.test(
    "favoriting and filing an old image cannot change latest-pair order",
    async () => {
      await request("/api/assets/old", "PATCH", { favorite: true });
      assert.deepEqual(
        (await state()).assets.map((a) => a.id),
        ["new", "middle", "old"],
      );
    },
  );
  await t.test(
    "legacy packs retain their garment image after gallery deletion",
    async () => {
      assert.equal(
        (await state()).packs.find((p) => p.id === "legacy").assetUrl,
        "/media/old.png",
      );
      await request("/api/assets/old", "DELETE");
      const current = await state();
      assert.ok(!current.assets.some((a) => a.id === "old"));
      assert.equal(
        (await request(current.packs.find((p) => p.id === "legacy").assetUrl))
          .status,
        200,
      );
    },
  );
  await t.test(
    "under-8MB photos exceeding the editing pixel limit fail at upload, before reservation",
    async () => {
      const large = await sharp({
        create: { width: 5000, height: 4000, channels: 3, background: "white" },
      })
        .jpeg()
        .toBuffer();
      assert.ok(large.length < 8 * 1024 * 1024);
      const response = await request("/api/uploads", "POST", {
        name: "20mp.jpg",
        data: `data:image/jpeg;base64,${large.toString("base64")}`,
      });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /16 megapixels/);
      assert.equal((await state()).budget.reserved, 0);
    },
  );
  await t.test(
    "valid images upload and malformed image data is rejected",
    async () => {
      const response = await request("/api/uploads", "POST", {
        name: "Valid.png",
        data: `data:image/png;base64,${image.toString("base64")}`,
      });
      assert.equal(response.status, 200);
      const invalid = await request("/api/uploads", "POST", {
        name: "Broken.jpg",
        data: `data:image/jpeg;base64,${Buffer.from([255, 216, 0, 0]).toString("base64")}`,
      });
      assert.equal(invalid.status, 400);
    },
  );
  await t.test(
    "saved compositions, avatar roles and image issues survive state reload without AI calls",
    async () => {
      const response = await request("/api/uploads", "POST", {
        name: "Placed artwork",
        data: `data:image/png;base64,${image.toString("base64")}`,
        kind: "garment",
        parentId: "middle",
        placement: {
          text: "BLOOM",
          x: 50,
          y: 40,
          scale: 30,
          rotation: 0,
          fontSize: 40,
          color: "#111111",
          textX: 25,
          textY: 65,
        },
      });
      assert.equal(response.status, 200);
      const asset = await response.json();
      assert.equal(asset.referenceId, "middle");
      assert.equal(asset.placement.textX, 25);
      await request(`/api/assets/${asset.id}`, "PATCH", { kind: "avatar" });
      assert.equal(
        (await state()).assets.find((a) => a.id === asset.id).kind,
        "avatar",
      );
      assert.equal(
        (
          await request("/api/reports", "POST", {
            assetId: asset.id,
            message: "Inspect the left sleeve stitching",
          })
        ).status,
        200,
      );
      assert.equal((await state()).reports[0].assetId, asset.id);
      assert.equal(
        (
          await request("/api/reports", "POST", {
            assetId: "not-owned",
            message: "This should be rejected",
          })
        ).status,
        400,
      );
      assert.equal((await state()).budget.reserved, 0);
    },
  );
  await t.test(
    "archived composition layers stay editable but cannot be reused as active owned references",
    async () => {
      const data = `data:image/png;base64,${image.toString("base64")}`;
      const baseLayer = await (
        await request("/api/uploads", "POST", {
          name: "Composition base",
          data,
        })
      ).json();
      const graphic = await (
        await request("/api/uploads", "POST", {
          name: "Graphic layer",
          kind: "graphic",
          data,
        })
      ).json();
      const body = {
        name: "Layered design",
        data,
        parentId: baseLayer.id,
        placement: {
          graphicId: graphic.id,
          text: "BLOOM",
          x: 35,
          y: 45,
          scale: 20,
          rotation: 15,
          fontSize: 32,
          color: "#111111",
        },
      };
      const composed = await (
        await request("/api/uploads", "POST", body)
      ).json();
      await request(`/api/assets/${baseLayer.id}`, "DELETE");
      await request(`/api/assets/${graphic.id}`, "DELETE");
      const workspace = await state();
      assert.ok(
        !workspace.assets.some((a) =>
          [baseLayer.id, graphic.id].includes(a.id),
        ),
      );
      const retained = workspace.assets.find((a) => a.id === composed.id);
      assert.equal(retained.compositionSources.base.url, baseLayer.url);
      assert.equal(retained.compositionSources.graphic.url, graphic.url);
      assert.equal(retained.placement.rotation, 15);
      assert.equal((await request(baseLayer.url)).status, 200);
      assert.equal((await request(graphic.url)).status, 200);
      assert.equal(
        (
          await request("/api/uploads", "POST", {
            ...body,
            placement: { ...body.placement, rotation: 30 },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request("/api/reports", "POST", {
            assetId: baseLayer.id,
            message: "Archived IDs are not active references",
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request("/api/uploads", "POST", {
            ...body,
            parentId: "not-owned",
          })
        ).status,
        400,
      );
      assert.equal((await state()).budget.reserved, 0);
    },
  );
});
