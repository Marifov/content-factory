/**
 * Reference Intelligence.
 *  1. measured (offline, always): cuts via ffmpeg scene detection, shot rhythm,
 *     dominant colours, loudness, size — real numbers from the file.
 *  2. semantic (Gemini, if GEMINI_API_KEY): composition, typography, motion,
 *     camera, transitions, audio rhythm as JSON.
 */
// light import: only the ffmpeg runner, not the Remotion renderer (keeps web functions small)
import { FFMPEG, FFPROBE, run } from "@content-factory/render-core/src/audio/media";
import type { ReferenceAnalysis } from "@content-factory/store";
import { config } from "./config";
import { gemini, geminiUpload } from "./providers/gemini";
import { extractJson } from "./providers/http";

export async function measureReference(file: string): Promise<ReferenceAnalysis["measured"]> {
  const probe = JSON.parse(
    (await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file])).stdout,
  );
  const durationSec = parseFloat(probe.format.duration);
  const v = probe.streams.find((s: any) => s.codec_type === "video");
  const hasAudio = probe.streams.some((s: any) => s.codec_type === "audio");

  const sc = await run(FFMPEG, [
    "-hide_banner", "-nostats", "-i", file,
    "-vf", "scale=320:-2,select='gt(scene,0.32)',showinfo", "-an", "-f", "null", "-",
  ]);
  const cuts = [...sc.stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => +parseFloat(m[1]!).toFixed(2));
  const shots = cuts.length + 1;

  // dominant colours: 8 frames → 1×1 averages, then a 5-colour palette over a 64-px mosaic
  const pal = await run(FFMPEG, [
    "-hide_banner", "-v", "error", "-i", file,
    "-vf", `fps=${Math.max(0.2, 8 / Math.max(1, durationSec)).toFixed(3)},scale=16:16,tile=8x1,scale=5:1:flags=area`,
    "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
  ]).catch(() => null);
  const dominantColors: string[] = [];
  if (pal) {
    const buf = pal.stdoutBuf;
    for (let i = 0; i + 2 < buf.length && dominantColors.length < 5; i += 3) {
      dominantColors.push("#" + [buf[i], buf[i + 1], buf[i + 2]].map((x) => x!.toString(16).padStart(2, "0")).join(""));
    }
  }

  let loudnessLUFS: number | undefined;
  if (hasAudio) {
    const r = await run(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"]);
    const tail = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
    const I = parseFloat(tail.match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? "NaN");
    if (Number.isFinite(I)) loudnessLUFS = I;
  }

  return {
    durationSec,
    cuts,
    avgShotSec: durationSec / shots,
    shotsPerMinute: (shots / durationSec) * 60,
    dominantColors,
    loudnessLUFS,
    width: v?.width,
    height: v?.height,
  };
}

const SEMANTIC_PROMPT = `Bu referens videoni montaj nuqtai nazaridan tahlil qil va faqat JSON qaytar:
{
 "rhythm": "montaj ritmi va tempi",
 "shots": "kadrlar davomiyligi va turlari",
 "composition": "vizual kompozitsiya",
 "colors": "rang palitrasi va grading",
 "typography": "shriftlar, o'lcham, joylashuv, animatsiya",
 "motionGraphics": "motion grafika elementlari",
 "camera": "kamera harakatlari",
 "transitions": "o'tishlar turi",
 "audio": "musiqa/ovoz ritmi, SFX",
 "hook": "birinchi 3 soniyada nima qiladi",
 "takeaways": ["original video uchun 3-6 ta amaliy xulosa"]
}`;

export async function analyzeReference(file: string, mime: string): Promise<ReferenceAnalysis> {
  const measured = await measureReference(file);
  const out: ReferenceAnalysis = { measured };
  if (!config.gemini.key()) {
    out.semanticError = "Gemini sozlanmagan (GEMINI_API_KEY) — faqat o'lchangan ko'rsatkichlar";
    return out;
  }
  try {
    const f = await geminiUpload(file, mime);
    const text = await gemini({
      parts: [{ file_data: { mime_type: f.mimeType, file_uri: f.uri } }, { text: SEMANTIC_PROMPT }],
      json: true,
    });
    out.semantic = extractJson(text) as Record<string, unknown>;
  } catch (e) {
    out.semanticError = (e as Error).message;
  }
  return out;
}

/** Word-level transcription via Gemini (used by Voice Studio). */
export async function transcribe(file: string, mime: string) {
  const f = await geminiUpload(file, mime);
  const text = await gemini({
    parts: [
      { file_data: { mime_type: f.mimeType, file_uri: f.uri } },
      {
        text: 'Audiodagi nutqni so\'zma-so\'z transkripsiya qil. Faqat JSON: {"language":"uz","text":"...","words":[{"text":"...","start":0.0,"end":0.4}]} (sekundlarda).',
      },
    ],
    json: true,
  });
  return extractJson(text) as { language: string; text: string; words: { text: string; start: number; end: number }[] };
}
