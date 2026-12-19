import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.CF_DATA_DIR = mkdtempSync(join(tmpdir(), "cf-store-"));
const { LocalStore, saveAssetBytes, assetFile, seed, getStore, BRAND_SEEDS } = await import("../src/index.ts");

test("put / get / update / list / remove", async () => {
  const s = new LocalStore();
  const p = await s.put("chats", { threadId: "t", role: "user", content: "salom" });
  assert.ok(p.id && p.createdAt);
  assert.equal((await s.get("chats", p.id))!.content, "salom");
  const u = await s.update("chats", p.id, { content: "hayr" });
  assert.equal(u.createdAt, p.createdAt);
  assert.equal((await s.list("chats", (c) => c.threadId === "t")).length, 1);
  await s.remove("chats", p.id);
  assert.equal(await s.get("chats", p.id), null);
});

test("ids cannot traverse paths", async () => {
  const s = new LocalStore();
  assert.equal(await s.get("projects", "../../etc/passwd"), null);
  await assert.rejects(s.put("projects", { id: "../x" } as any));
});

test("claimJob: exactly one claimer wins, others get nothing", async () => {
  const s = new LocalStore();
  const j = await s.put("jobs", { type: "render", status: "queued", payload: {}, progress: 0, log: [] });
  const results = await Promise.all([s.claimJob(), s.claimJob(), s.claimJob()]);
  const won = results.filter((r) => r && r.id === j.id);
  assert.equal(won.length, 1);
  assert.equal((await s.get("jobs", j.id))!.status, "running");
});

test("assets are written once with safe names and registered", async () => {
  const a = await saveAssetBytes(new TextEncoder().encode("abc"), { name: "../../Интервью 1?.mp4", source: "upload" });
  assert.equal(a.kind, "video");
  assert.ok(!a.path.includes(".."));
  assert.equal(readFileSync(assetFile(a), "utf8"), "abc");
});

test("seed creates the 8 brands without invented facts", async () => {
  await seed(join(import.meta.dirname, "..", "..", ".."));
  const brands = await getStore().list("brands");
  assert.equal(brands.length, BRAND_SEEDS.length);
  for (const b of brands) {
    assert.deepEqual(b.approvedFacts, []);
    assert.deepEqual(b.phones, []);
  }
  assert.ok(await getStore().get("templates", "m0-demo"));
  assert.ok(existsSync(join(process.env.CF_DATA_DIR!, "db", "brands")));
});
