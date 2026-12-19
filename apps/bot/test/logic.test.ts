import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.CF_DATA_DIR = mkdtempSync(join(tmpdir(), "cf-bot-"));
delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;
const { isAllowed, createFromBrief, createFromTemplate, statusText } = await import("../src/logic.ts");
const { seed, getStore } = await import("@content-factory/store");
await seed(join(import.meta.dirname, "..", "..", ".."));

test("allow-list: nobody without config, only listed ids with it", () => {
  delete process.env.TELEGRAM_ALLOWED_USERS;
  assert.equal(isAllowed(123), false);
  process.env.TELEGRAM_ALLOWED_USERS = "123, 456";
  assert.equal(isAllowed(123), true);
  assert.equal(isAllowed(789), false);
  assert.equal(isAllowed(undefined), false);
});

test("brief flow refuses honestly without AI keys", async () => {
  await assert.rejects(createFromBrief({ chatId: 1, category: "general", brief: "Yangi aksiya haqida video" }), /AI kalitlari/);
});

test("brief flow with a key: project + ai-generate job with render and notify; medical needs approval", async () => {
  process.env.ANTHROPIC_API_KEY = "x";
  const { project, job } = await createFromBrief({ chatId: 42, category: "medical", brief: "Klinikada yangi bo‘lim ochildi. Qabul vaqtlari haqida." });
  assert.equal(project.approval.required, true);
  assert.equal(job.type, "ai-generate");
  assert.equal(job.payload.render, true);
  assert.equal(job.notifyChatId, 42);
  delete process.env.ANTHROPIC_API_KEY;
});

test("template flow works without AI: project with timeline + render job", async () => {
  const { project, job } = await createFromTemplate(7, "m0-demo");
  assert.ok(project.timeline);
  assert.equal(job.type, "render");
  assert.equal(job.notifyChatId, 7);
  assert.match(await statusText(7), /navbatda render/);
  assert.equal((await getStore().list("revisions", (r) => r.projectId === project.id)).length, 1);
});
