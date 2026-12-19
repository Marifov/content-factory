/**
 * prepare: validated timeline → resolved timeline + a sandboxed `public/` folder
 * containing everything the renderer may read (fonts, copies of user assets,
 * generated voice / music / sfx). Original user media is only ever copied.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FORMAT_SIZE,
  validateTimeline,
  type ResolvedScene,
  type ResolvedTimeline,
  type TimelineT,
  type WordTiming,
} from "@content-factory/schema";
import { EspeakEngine, makeVoice, type VoiceEngine, type VoiceResult } from "../audio/voice";
import { VoiceLabEngine } from "../audio/voicelab";
import { synthMusic, synthSfx, type SfxKind } from "../audio/synth";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PACKAGE_ROOT = resolve(HERE, "../..");

export interface PrepareOptions {
  /** folder with the user's media (images / clips). Read-only. */
  assetsDir?: string;
  /** job working folder; created if missing */
  workDir: string;
  log?: (msg: string) => void;
}

export interface Prepared {
  resolved: ResolvedTimeline;
  publicDir: string;
  warnings: string[];
  voiceTiming: Record<string, VoiceResult["timing"]>;
}

function collectAssetPaths(tl: TimelineT): string[] {
  const out = new Set<string>();
  for (const s of tl.scenes) for (const l of s.layers) if (l.type === "image" || l.type === "video") out.add(l.src);
  return [...out];
}

function copyAssets(tl: TimelineT, assetsDir: string | undefined, publicDir: string) {
  const paths = collectAssetPaths(tl);
  if (paths.length === 0) return;
  if (!assetsDir) throw new Error(`Timeline media ishlatadi (${paths.join(", ")}), lekin --assets papkasi berilmagan`);
  const root = realpathSync(assetsDir);
  for (const p of paths) {
    const src = join(root, p);
    if (!existsSync(src)) throw new Error(`Asset topilmadi: ${p}`);
    const real = realpathSync(src);
    // symlinks must not escape the user's asset folder
    if (real !== root && !real.startsWith(root + sep)) throw new Error(`Asset papkadan tashqariga chiqadi: ${p}`);
    if (!statSync(real).isFile()) throw new Error(`Asset fayl emas: ${p}`);
    const dst = join(publicDir, "assets", p);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(real, dst);
  }
}

export async function prepare(input: unknown, opts: PrepareOptions): Promise<Prepared> {
  const log = opts.log ?? (() => {});
  const tl = validateTimeline(input);
  const warnings: string[] = [];
  const fps = tl.meta.fps;
  const { width, height } = FORMAT_SIZE[tl.meta.format];

  const publicDir = resolve(opts.workDir, "public");
  mkdirSync(join(publicDir, "audio"), { recursive: true });
  cpSync(join(PACKAGE_ROOT, "public", "fonts"), join(publicDir, "fonts"), { recursive: true });
  copyAssets(tl, opts.assetsDir, publicDir);

  // ── voice ──
  const voices = new Map<string, VoiceResult>();
  const voiceTiming: Record<string, VoiceResult["timing"]> = {};
  const scenesWithVoice = tl.scenes.filter((s) => s.voice);
  if (scenesWithVoice.length && tl.voice.engine === "none") {
    warnings.push("voice.engine = none: sahnalardagi `voice` matnlari faqat subtitr uchun ishlatilmaydi (ovoz yo'q)");
  }
  if (tl.voice.engine !== "none") {
    const engine: VoiceEngine =
      tl.voice.engine === "voicelab"
        ? new VoiceLabEngine({ voiceId: tl.voice.voiceId, language: tl.voice.language })
        : new EspeakEngine({ language: tl.voice.language, speed: tl.voice.speed, pitch: tl.voice.pitch });
    for (const s of scenesWithVoice) {
      log(`ovoz: ${s.id}`);
      const v = await makeVoice(engine, s.voice!, join(publicDir, "audio", `voice-${s.id}.wav`));
      voices.set(s.id, v);
      voiceTiming[s.id] = v.timing;
    }
  }

  // ── scene lengths ──
  const durF: number[] = tl.scenes.map((s) => {
    const v = voices.get(s.id);
    const needed = v ? s.voiceDelay + v.duration + 0.15 : 0;
    let d = s.duration ?? (v ? s.voiceDelay + v.duration + s.padding : 1);
    if (v && d < needed) {
      warnings.push(`${s.id}: duration ${d.toFixed(2)}s ovozdan qisqa — ${needed.toFixed(2)}s gacha uzaytirildi`);
      d = needed;
    }
    return Math.max(1, Math.round(d * fps));
  });

  // ── transitions (overlap into the previous scene) ──
  const trF: number[] = tl.scenes.map((s, i) => {
    if (i === 0 || !s.transition || s.transition.type === "none") return 0;
    return Math.max(1, Math.round(s.transition.duration * fps));
  });
  for (let i = 1; i < tl.scenes.length; i++) {
    const prev = tl.scenes[i - 1]!;
    const pv = voices.get(prev.id);
    // the previous voice line must finish before the transition starts
    if (pv) {
      const voiceEndF = Math.ceil((prev.voiceDelay + pv.duration + 0.1) * fps);
      if (durF[i - 1]! - trF[i]! < voiceEndF) durF[i - 1] = voiceEndF + trF[i]!;
    }
    // Remotion requires a transition to be shorter than both neighbours
    const maxT = Math.min(durF[i - 1]!, durF[i]!) - 1;
    if (trF[i]! > maxT) {
      warnings.push(`${tl.scenes[i]!.id}: transition qisqartirildi (${trF[i]} → ${maxT} kadr)`);
      trF[i] = Math.max(0, maxT);
    }
  }

  const scenes: ResolvedScene[] = [];
  const words: WordTiming[] = [];
  const speechWindows: [number, number][] = [];
  let from = 0;
  tl.scenes.forEach((s, i) => {
    if (i > 0) from = scenes[i - 1]!.from + scenes[i - 1]!.durationInFrames - trF[i]!;
    const v = voices.get(s.id);
    const rs: ResolvedScene = { ...s, from, durationInFrames: durF[i]!, transitionFrames: trF[i]! };
    if (v) {
      // snap voice start to a frame so audio and captions share one clock
      const startF = from + Math.round(s.voiceDelay * fps);
      const start = startF / fps;
      rs.voiceAsset = `audio/voice-${s.id}.wav`;
      rs.voiceStart = start;
      rs.voiceDuration = v.duration;
      for (const w of v.words) words.push({ text: w.text, start: start + w.start, end: start + w.end });
      for (const [a, b] of v.segments) speechWindows.push([start + a, start + b]);
    }
    scenes.push(rs);
  });
  const last = scenes[scenes.length - 1]!;
  const durationInFrames = last.from + last.durationInFrames;
  const seconds = durationInFrames / fps;

  // ── music & sfx ──
  let musicAsset: string | undefined;
  if (tl.music.preset !== "none") {
    log("musiqa sintezi");
    synthMusic(join(publicDir, "audio", "music.wav"), seconds + 0.2, tl.music.preset, tl.music.bpm);
    musicAsset = "audio/music.wav";
  }
  const sfxAssets: ResolvedTimeline["sfxAssets"] = [];
  const made = new Set<SfxKind>();
  for (const s of scenes) {
    for (const x of s.sfx) {
      if (!made.has(x.kind)) {
        synthSfx(join(publicDir, "audio", `sfx-${x.kind}.wav`), x.kind);
        made.add(x.kind);
      }
      const at = s.from / fps + x.at;
      if (at < seconds) sfxAssets.push({ kind: x.kind, asset: `audio/sfx-${x.kind}.wav`, at });
    }
  }

  const { scenes: _omit, ...rest } = tl;
  const resolved: ResolvedTimeline = {
    ...rest,
    width,
    height,
    durationInFrames,
    scenes,
    words,
    musicAsset,
    sfxAssets,
    speechWindows,
  };
  return { resolved, publicDir, warnings, voiceTiming };
}

/** Frame range [first, last] (inclusive) that belongs to a scene, for partial re-renders. */
export function sceneFrameRange(tl: ResolvedTimeline, sceneId: string): [number, number] {
  const s = tl.scenes.find((x) => x.id === sceneId);
  if (!s) throw new Error(`Sahna topilmadi: ${sceneId}. Mavjud: ${tl.scenes.map((x) => x.id).join(", ")}`);
  return [s.from, s.from + s.durationInFrames - 1];
}
