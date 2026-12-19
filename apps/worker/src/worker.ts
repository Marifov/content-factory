/**
 * Production queue worker. Two lanes so a long render does not block quick jobs:
 *   heavy: render, veo
 *   light: ai-generate, ai-edit, reference, openai-image, tts, publish
 * Run several workers on several machines safely: jobs are claimed atomically.
 */
import { getStore, seed, type Job } from "@content-factory/store";
import { handlers, notify } from "./handlers";
import { loadEnv, repoRoot } from "./env";

loadEnv();
const store = getStore();
const LANES: Record<string, string[]> = {
  heavy: ["render", "veo"],
  light: ["ai-generate", "ai-edit", "reference", "openai-image", "tts", "publish"],
};

async function runJob(job: Job) {
  const lines: string[] = [...job.log];
  const log = async (m: string) => {
    lines.push(`${new Date().toISOString().slice(11, 19)} ${m}`);
    await store.update("jobs", job.id, { log: lines.slice(-200) });
  };
  const progress = async (p: number) => {
    await store.update("jobs", job.id, { progress: Math.max(0, Math.min(100, Math.round(p))) });
  };
  const h = handlers[job.type];
  let done: Job;
  try {
    if (!h) throw new Error(`noma'lum job turi: ${job.type}`);
    await log(`boshlandi: ${job.type}`);
    const result = await h({ job, log, progress });
    done = await store.update("jobs", job.id, { status: "done", progress: 100, result, finishedAt: new Date().toISOString() });
    console.log(`[worker] ✔ ${job.type} ${job.id}`);
  } catch (e) {
    const msg = (e as Error).message;
    await log(`xato: ${msg}`);
    done = await store.update("jobs", job.id, { status: "failed", error: msg, finishedAt: new Date().toISOString() });
    console.error(`[worker] ✘ ${job.type} ${job.id}: ${msg}`);
  }
  try {
    await notify(done);
    if (done.notifyChatId) await store.update("jobs", job.id, { notified: true });
  } catch (e) {
    console.error("[worker] telegram xabari yuborilmadi:", (e as Error).message);
  }
}

async function lane(name: string, types: string[], once: boolean) {
  for (;;) {
    const job = await store.claimJob(types);
    if (job) await runJob(job);
    else if (once) return;
    else await new Promise((r) => setTimeout(r, 1500));
  }
}

const once = process.argv.includes("--once");
await seed(repoRoot());
console.log(`[worker] ishga tushdi (store: ${store.kind}${once ? ", --once" : ""})`);
await Promise.all(Object.entries(LANES).map(([n, t]) => lane(n, t, once)));
