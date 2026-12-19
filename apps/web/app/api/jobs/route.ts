import { enqueue } from "@content-factory/store";
import { config, NotConfiguredError } from "@content-factory/orchestrator";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const projectId = u.searchParams.get("projectId");
  const status = u.searchParams.get("status");
  const s = await db();
  const jobs = await s.list("jobs", (j) => (!projectId || j.projectId === projectId) && (!status || j.status === status));
  return ok(jobs.slice(0, Number(u.searchParams.get("limit")) || 200));
}

/** Studio jobs: Veo video, OpenAI image, TTS. Each checks its keys up front. */
export async function POST(req: Request) {
  try {
    const b = await body<{ type: string; payload: Record<string, unknown> }>(req);
    const pl = b.payload ?? {};
    if (b.type === "veo") {
      if (!config.veo.key()) throw new NotConfiguredError("Veo (Gemini API)", ["GEMINI_API_KEY"]);
      if (!String(pl.prompt ?? "").trim()) throw new Error("prompt bo'sh");
      return ok(await enqueue("veo", {
        prompt: String(pl.prompt).slice(0, 4000),
        aspectRatio: pl.aspectRatio === "16:9" ? "16:9" : "9:16",
        negativePrompt: pl.negativePrompt ? String(pl.negativePrompt).slice(0, 1000) : undefined,
        imageAssetId: pl.imageAssetId || undefined,
        projectId: pl.projectId || undefined,
        brandId: pl.brandId || undefined,
      }), 202);
    }
    if (b.type === "openai-image") {
      if (!config.openai.key()) throw new NotConfiguredError("OpenAI rasm", ["OPENAI_API_KEY"]);
      if (!String(pl.prompt ?? "").trim()) throw new Error("prompt bo'sh");
      const size = ["1024x1024", "1024x1536", "1536x1024"].includes(String(pl.size)) ? pl.size : "1024x1536";
      return ok(await enqueue("openai-image", { prompt: String(pl.prompt).slice(0, 4000), size, projectId: pl.projectId, brandId: pl.brandId }), 202);
    }
    if (b.type === "tts") {
      const engine = pl.engine === "voicelab" ? "voicelab" : "espeak-ng";
      if (engine === "voicelab" && !(process.env.VOICELAB_TTS_URL && process.env.VOICELAB_API_KEY)) {
        throw new NotConfiguredError("VoiceLab", ["VOICELAB_TTS_URL", "VOICELAB_API_KEY"]);
      }
      const text = String(pl.text ?? "").trim();
      if (!text) throw new Error("matn bo'sh");
      return ok(await enqueue("tts", {
        text: text.slice(0, 3000), engine, voiceId: pl.voiceId || undefined,
        speed: Math.min(260, Math.max(80, Number(pl.speed) || 145)), language: ["uz", "ru", "en"].includes(String(pl.language)) ? pl.language : "uz",
        brandId: pl.brandId || undefined, projectId: pl.projectId || undefined,
      }), 202);
    }
    throw new Error("bu turdagi job bu yerdan yaratilmaydi");
  } catch (e) {
    return fail(e);
  }
}
