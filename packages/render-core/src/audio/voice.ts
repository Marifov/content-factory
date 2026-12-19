/**
 * Narrator voice.
 *
 * M0 engine: espeak-ng (offline, free, supports Uzbek). Quality is robotic —
 * it exists so the full pipeline (voice → subtitles → ducking → mix) can be
 * proven end-to-end without API keys. M1 plugs VoiceLab in behind the same
 * `VoiceEngine` interface; the rest of the pipeline does not change.
 */
import { existsSync } from "node:fs";
import { FFMPEG, probeDuration, run, speechSegments } from "./media";

export interface VoiceResult {
  path: string;
  duration: number;
  /** word timings relative to the start of this voice clip */
  words: { text: string; start: number; end: number }[];
  /** non-silent segments relative to the clip start */
  segments: [number, number][];
  /** how the word timings were obtained — reported in QC, never hidden */
  timing: "segment-aligned" | "proportional";
}

export interface VoiceEngine {
  name: string;
  synthesize(text: string, outWav: string): Promise<void>;
}

export class EspeakEngine implements VoiceEngine {
  name = "espeak-ng";
  constructor(private opts: { language: string; speed: number; pitch: number }) {}
  async synthesize(text: string, outWav: string) {
    const raw = `${outWav}.raw.wav`;
    // text goes through stdin, so nothing in it can be read as a CLI flag
    await run(
      process.env.CF_ESPEAK ?? "espeak-ng",
      ["-v", this.opts.language, "-s", String(this.opts.speed), "-p", String(this.opts.pitch), "-w", raw, "--stdin"],
      { stdin: text },
    );
    // light voice chain: 48 kHz, rumble cut, presence lift, gentle compression
    await run(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error", "-i", raw,
      "-af",
      "aresample=48000,highpass=f=90,equalizer=f=3000:t=q:w=1.2:g=3,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,volume=1.4",
      "-ac", "1", "-c:a", "pcm_s16le", outWav,
    ]);
  }
}

export async function checkEspeak(): Promise<boolean> {
  try {
    await run(process.env.CF_ESPEAK ?? "espeak-ng", ["--version"]);
    return true;
  } catch {
    return false;
  }
}

/** Rough spoken weight of a word (Latin-script Uzbek): vowel groups, digits are long. */
export function wordWeight(w: string): number {
  const clean = w.toLowerCase().replace(/[‘’ʻʼ`']/g, "");
  const digits = (clean.match(/\d/g) ?? []).length;
  const vowels = (clean.match(/[aeiouаеёиоуэюяўы]+/g) ?? []).length;
  return 0.35 + Math.max(1, vowels) + digits * 1.4;
}

export function splitWords(text: string): string[] {
  return text.split(/\s+/).map((w) => w.trim()).filter((w) => /[\p{L}\p{N}]/u.test(w));
}

/** Split words into phrases at punctuation that produces an audible pause. */
export function phrases(words: string[]): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    if (/[.,!?;:…—]$/.test(w)) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

function distribute(words: string[], start: number, end: number) {
  const weights = words.map(wordWeight);
  const total = weights.reduce((a, b) => a + b, 0);
  let t = start;
  return words.map((text, i) => {
    const d = ((end - start) * weights[i]!) / total;
    const w = { text, start: t, end: t + d };
    t += d;
    return w;
  });
}

/**
 * Word timings: phrases are snapped to the real non-silent segments measured
 * in the audio; inside a phrase, words are spread by spoken weight.
 */
export function alignWords(text: string, segments: [number, number][], duration: number) {
  const words = splitWords(text);
  if (words.length === 0) return { words: [], timing: "proportional" as const };
  const ph = phrases(words);
  if (segments.length === ph.length) {
    const out = ph.flatMap((p, i) => distribute(p, segments[i]![0], segments[i]![1]));
    return { words: out, timing: "segment-aligned" as const };
  }
  const s = segments[0]?.[0] ?? 0;
  const e = segments[segments.length - 1]?.[1] ?? duration;
  return { words: distribute(words, s, e), timing: "proportional" as const };
}

export async function makeVoice(engine: VoiceEngine, text: string, outWav: string): Promise<VoiceResult> {
  await engine.synthesize(text, outWav);
  if (!existsSync(outWav)) throw new Error(`Ovoz fayli yaratilmadi: ${outWav}`);
  const duration = await probeDuration(outWav);
  const segments = await speechSegments(outWav);
  const { words, timing } = alignWords(text, segments, duration);
  return { path: outWav, duration, words, segments, timing };
}
