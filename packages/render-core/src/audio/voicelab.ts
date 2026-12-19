/**
 * VoiceLab TTS adapter — the API slot for the Uzbek narrator.
 *
 * The exact VoiceLab request format was not available when this was written,
 * so the HTTP contract lives in ONE place (buildRequest / readAudio below).
 * Configure with env:
 *   VOICELAB_TTS_URL        full endpoint URL
 *   VOICELAB_API_KEY        key
 *   VOICELAB_VOICE_ID       default voice
 *   VOICELAB_AUTH_HEADER    optional, default "Authorization" (value "Bearer <key>");
 *                           any other header name gets the raw key
 * Accepted responses: raw audio (Content-Type audio/*), or JSON with
 * `audio_base64` | `audio` (base64) | `audio_url`.
 */
import { writeFileSync } from "node:fs";
import { FFMPEG, run } from "./media";
import type { VoiceEngine } from "./voice";

export function voicelabConfigured() {
  return !!(process.env.VOICELAB_TTS_URL && process.env.VOICELAB_API_KEY);
}

export function buildRequest(text: string, voiceId: string | undefined, language: string) {
  const header = process.env.VOICELAB_AUTH_HEADER || "Authorization";
  const key = process.env.VOICELAB_API_KEY!;
  return {
    url: process.env.VOICELAB_TTS_URL!,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [header]: header.toLowerCase() === "authorization" ? `Bearer ${key}` : key,
      },
      body: JSON.stringify({ text, voice_id: voiceId ?? process.env.VOICELAB_VOICE_ID, language }),
    } satisfies RequestInit,
  };
}

export async function readAudio(res: Response): Promise<Buffer> {
  const ct = res.headers.get("content-type") ?? "";
  if (ct.startsWith("audio/") || ct === "application/octet-stream") return Buffer.from(await res.arrayBuffer());
  const j = (await res.json()) as Record<string, string>;
  const b64 = j.audio_base64 ?? j.audio;
  if (b64) return Buffer.from(b64, "base64");
  if (j.audio_url) return Buffer.from(await (await fetch(j.audio_url)).arrayBuffer());
  throw new Error("VoiceLab javobida audio topilmadi");
}

export class VoiceLabEngine implements VoiceEngine {
  name = "voicelab";
  constructor(private opts: { voiceId?: string; language: string }) {}
  async synthesize(text: string, outWav: string) {
    if (!voicelabConfigured()) throw new Error("VoiceLab sozlanmagan: VOICELAB_TTS_URL va VOICELAB_API_KEY kiriting");
    const { url, init } = buildRequest(text, this.opts.voiceId, this.opts.language);
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`VoiceLab xatosi ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const raw = `${outWav}.src`;
    writeFileSync(raw, await readAudio(res));
    await run(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error", "-i", raw,
      "-af", "aresample=48000,highpass=f=70", "-ac", "1", "-c:a", "pcm_s16le", outWav,
    ]);
  }
}
