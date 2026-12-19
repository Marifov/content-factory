import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderTimeline, runQc, EspeakEngine, VoiceLabEngine, makeVoice, probeDuration, type QcReport } from "@content-factory/render-core";
import {
  assetFile, assetsRoot, enqueue, getStore, rendersRoot, saveAssetBytes, saveAssetFile, NEEDS_APPROVAL,
  type Job, type Project,
} from "@content-factory/store";
import {
  analyzeReference, buildTimeline, config, editTimeline, openaiImage, tgSendMessage, tgSendVideo,
  veoStart, veoWait, writeScript,
} from "@content-factory/orchestrator";

export interface Ctx {
  job: Job;
  log: (m: string) => Promise<void>;
  progress: (p: number) => Promise<void>;
}

const store = getStore();

async function project(id: unknown): Promise<Project> {
  const p = await store.get("projects", String(id));
  if (!p) throw new Error(`loyiha topilmadi: ${id}`);
  return p;
}

async function saveRevision(p: Project, kind: "timeline" | "script", data: unknown, source: "ai" | "user", note: string) {
  await store.put("revisions", { projectId: p.id, kind, data, source, note });
}

export const handlers: Record<string, (c: Ctx) => Promise<Record<string, unknown>>> = {
  // ── brief → script → timeline (→ optional render) ──
  async "ai-generate"({ job, log, progress }) {
    let p = await project(job.payload.projectId);
    await store.update("projects", p.id, { status: "generating" });
    try {
      const brand = p.brandId ? await store.get("brands", p.brandId) : null;
      const script = await writeScript(p, brand, (m) => void log(m));
      await saveRevision(p, "script", script, "ai", `ssenariy (${script.source})`);
      p = await store.update("projects", p.id, { script });
      await progress(40);
      const assets = await store.list("assets", (a) => a.projectId === p.id || (!!p.brandId && a.brandId === p.brandId));
      const r = await buildTimeline(p, script, brand, assets, (m) => void log(m));
      await saveRevision(p, "timeline", r.timeline, "ai", `timeline (${r.source}, ${r.attempts}-urinish)`);
      await store.update("projects", p.id, { timeline: r.timeline, status: "ready" });
      await progress(100);
      if (job.payload.render) {
        const rj = await enqueue("render", { projectId: p.id }, { projectId: p.id, notifyChatId: job.notifyChatId });
        await log(`render navbatga qo'yildi: ${rj.id}`);
      }
      return { scriptSource: script.source, timelineSource: r.source, attempts: r.attempts };
    } catch (e) {
      await store.update("projects", p.id, { status: p.timeline ? "ready" : "draft" });
      throw e;
    }
  },

  async "ai-edit"({ job, log }) {
    const p = await project(job.payload.projectId);
    if (!p.timeline) throw new Error("loyihada timeline yo'q");
    const r = await editTimeline(p.timeline, String(job.payload.instruction), (m) => void log(m));
    await saveRevision(p, "timeline", r.timeline, "ai", `AI tahrir: ${String(job.payload.instruction).slice(0, 120)}`);
    await store.update("projects", p.id, { timeline: r.timeline });
    return { source: r.source, attempts: r.attempts };
  },

  // ── render a project's current timeline ──
  async render({ job, log, progress }) {
    const p = await project(job.payload.projectId);
    if (!p.timeline) throw new Error("loyihada timeline yo'q");
    await store.update("projects", p.id, { status: "rendering", lastRenderJobId: job.id });
    const outDir = join(rendersRoot(), job.id);
    mkdirSync(outDir, { recursive: true });
    const output = join(outDir, "out.mp4");
    let lastPct = 0;
    try {
      const res = await renderTimeline(p.timeline, {
        output,
        assetsDir: assetsRoot(),
        workDir: join(outDir, "work"),
        scene: job.payload.scene ? String(job.payload.scene) : undefined,
        log: (m) => {
          const pct = m.match(/render (\d+)%/);
          if (pct) {
            const v = Math.round(5 + Number(pct[1]) * 0.85);
            if (v !== lastPct) { lastPct = v; void progress(v); }
          } else void log(m);
        },
      });
      const qc: QcReport = await runQc(output, res.prepared.resolved, { fullVideo: !job.payload.scene });
      qc.checks.push(...res.consistency);
      qc.passed = qc.checks.every((c) => c.ok);
      const asset = await saveAssetFile(output, {
        name: `${p.title}${job.payload.scene ? `-${job.payload.scene}` : ""}.mp4`,
        source: "render",
        projectId: p.id,
        brandId: p.brandId,
        durationSec: res.seconds,
      });
      await store.update("projects", p.id, { status: "rendered" });
      for (const w of res.prepared.warnings) await log(`ogohlantirish: ${w}`);
      return {
        assetId: asset.id,
        seconds: res.seconds,
        renderMs: res.renderMs,
        qcPassed: qc.passed,
        qc: qc.checks,
        measured: qc.measured,
        scene: job.payload.scene ?? null,
        needsApproval: NEEDS_APPROVAL.includes(p.category) && !p.approval.approved,
      };
    } catch (e) {
      await store.update("projects", p.id, { status: "failed" });
      throw e;
    }
  },

  async reference({ job, log }) {
    const p = await project(job.payload.projectId);
    const a = await store.get("assets", String(job.payload.assetId));
    if (!a) throw new Error("referens asset topilmadi");
    await log("referens o'lchanmoqda (ffmpeg)" + (config.gemini.key() ? " + Gemini tahlili" : ""));
    const analysis = await analyzeReference(assetFile(a), a.mime);
    await store.update("projects", p.id, { referenceAssetId: a.id, referenceAnalysis: analysis });
    return { cuts: analysis.measured.cuts.length, semantic: !!analysis.semantic, semanticError: analysis.semanticError ?? null };
  },

  async veo({ job, log, progress }) {
    const pl = job.payload as { prompt: string; aspectRatio?: "9:16" | "16:9"; negativePrompt?: string; imageAssetId?: string; projectId?: string; brandId?: string };
    let image: { bytes: Buffer; mime: string } | undefined;
    if (pl.imageAssetId) {
      const img = await store.get("assets", pl.imageAssetId);
      if (!img) throw new Error("boshlang'ich rasm topilmadi");
      image = { bytes: readFileSync(assetFile(img)), mime: img.mime };
    }
    const op = await veoStart({ prompt: pl.prompt, aspectRatio: pl.aspectRatio ?? "9:16", negativePrompt: pl.negativePrompt, image });
    await log(`Veo operatsiyasi: ${op}`);
    const bytes = await veoWait(op, (i) => void progress(Math.min(95, 5 + i * 3)));
    const asset = await saveAssetBytes(bytes, {
      name: `veo-${Date.now()}.mp4`, source: "veo", prompt: pl.prompt, projectId: pl.projectId, brandId: pl.brandId,
      parentAssetId: pl.imageAssetId,
    });
    const dur = await probeDuration(assetFile(asset)).catch(() => undefined);
    if (dur) await store.update("assets", asset.id, { durationSec: dur });
    return { assetId: asset.id };
  },

  async "openai-image"({ job }) {
    const pl = job.payload as { prompt: string; size?: any; projectId?: string; brandId?: string };
    const bytes = await openaiImage({ prompt: pl.prompt, size: pl.size });
    const asset = await saveAssetBytes(bytes, {
      name: `image-${Date.now()}.png`, source: "openai-image", prompt: pl.prompt, projectId: pl.projectId, brandId: pl.brandId,
    });
    return { assetId: asset.id };
  },

  async tts({ job, log }) {
    const pl = job.payload as { text: string; engine: "espeak-ng" | "voicelab"; voiceId?: string; speed?: number; language?: string; brandId?: string; projectId?: string };
    const engine = pl.engine === "voicelab"
      ? new VoiceLabEngine({ voiceId: pl.voiceId, language: pl.language ?? "uz" })
      : new EspeakEngine({ language: pl.language ?? "uz", speed: pl.speed ?? 145, pitch: 40 });
    const tmp = join(rendersRoot(), job.id);
    mkdirSync(tmp, { recursive: true });
    const wav = join(tmp, "voice.wav");
    const v = await makeVoice(engine, pl.text, wav);
    await log(`${engine.name}: ${v.duration.toFixed(2)}s, so'z vaqtlari: ${v.timing}`);
    const asset = await saveAssetFile(wav, {
      name: `ovoz-${Date.now()}.wav`, source: "tts", prompt: pl.text, durationSec: v.duration, brandId: pl.brandId, projectId: pl.projectId,
    });
    return { assetId: asset.id, duration: v.duration, timing: v.timing, words: v.words };
  },

  // ── publish: blocked until a human approves news / medical content ──
  async publish({ job, log }) {
    const p = await project(job.payload.projectId);
    if (NEEDS_APPROVAL.includes(p.category) && !p.approval.approved) {
      throw new Error(`"${p.category}" kontenti inson tomonidan tasdiqlanmagan — e'lon qilinmaydi`);
    }
    const target = config.telegram.publishChatId();
    if (!target) throw new Error("TELEGRAM_PUBLISH_CHAT_ID sozlanmagan");
    const render = p.lastRenderJobId ? await store.get("jobs", p.lastRenderJobId) : null;
    const assetId = render?.result?.assetId as string | undefined;
    if (!assetId) throw new Error("e'lon qilish uchun tayyor render yo'q");
    const a = await store.get("assets", assetId);
    if (!a) throw new Error("render fayli topilmadi");
    const file = assetFile(a);
    if (statSync(file).size > 50 * 1024 * 1024) throw new Error("Bot API 50 MB dan katta faylni yubora olmaydi");
    await tgSendVideo(target, file, String(job.payload.caption ?? p.title));
    await store.update("projects", p.id, { publishedAt: new Date().toISOString() });
    await log(`Telegram'ga yuborildi: ${target}`);
    return { chat: target };
  },
};

/** After a job finishes, tell the Telegram user who asked for it. */
export async function notify(job: Job) {
  if (!job.notifyChatId || !config.telegram.token()) return;
  const chat = job.notifyChatId;
  if (job.status === "failed") return tgSendMessage(chat, `❌ ${job.type} xato: ${job.error}`);
  if (job.type === "render" && job.result?.assetId) {
    const a = await store.get("assets", String(job.result.assetId));
    if (a && existsSync(assetFile(a))) {
      const note = job.result.needsApproval ? "\n⚠️ Tibbiy/yangilik kontenti: e'londan oldin platformada tasdiqlang." : "";
      const qc = job.result.qcPassed ? "QC ✔" : "QC ✘ — platformada hisobotni ko'ring";
      if (statSync(assetFile(a)).size <= 50 * 1024 * 1024) return tgSendVideo(chat, assetFile(a), `${a.name}\n${qc}${note}`);
      return tgSendMessage(chat, `✅ Tayyor: ${a.name} (50 MB dan katta — platformadan yuklab oling). ${qc}${note}`);
    }
  }
  if (job.type === "ai-generate") return tgSendMessage(chat, `✅ Ssenariy va montaj rejasi tayyor. Render boshlanadi.`);
  return tgSendMessage(chat, `✅ ${job.type} tayyor.`);
}
