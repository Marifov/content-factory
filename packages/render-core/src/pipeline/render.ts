import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import type { ResolvedTimeline } from "@content-factory/schema";
import { FFMPEG, FFPROBE, run } from "../audio/media";
import { compareReferenceFrames, type QcCheck } from "./qc";
import { PACKAGE_ROOT, prepare, sceneFrameRange, type Prepared } from "./prepare";

export interface RenderOptions {
  output: string;
  assetsDir?: string;
  workDir?: string;
  /** re-render only this scene (output contains just that scene) */
  scene?: string;
  /**
   * Parallel browser tabs. Default 1: with a system Chrome for Testing, >1 was
   * measured to corrupt frames (tiling). Raise only after the reference check passes.
   */
  concurrency?: number;
  /** compare sampled output frames with independent stills (default true) */
  referenceCheck?: boolean;
  crf?: number;
  log?: (msg: string) => void;
}

export interface RenderResult {
  output: string;
  prepared: Prepared;
  frameRange: [number, number];
  seconds: number;
  renderMs: number;
  consistency: QcCheck[];
}

/**
 * Browser: an explicit CF_BROWSER, else a Chrome for Testing found on the
 * machine, else Remotion downloads its own headless shell (Docker worker).
 */
function browserOptions() {
  const candidates = [process.env.CF_BROWSER, "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean) as string[];
  const found = candidates.find((p) => existsSync(p));
  return found ? { browserExecutable: found, chromeMode: "chrome-for-testing" as const } : {};
}

async function serveUrlFor(publicDir: string, log: (m: string) => void) {
  log("bundle");
  return bundle({
    entryPoint: join(PACKAGE_ROOT, "src", "remotion", "index.tsx"),
    publicDir,
    enableCaching: true,
  });
}

/**
 * Loudness mastering to -14 LUFS with true peak ≤ -1.5 dBTP (social platforms).
 * Pass 1 measures (EBU R128); pass 2 applies one static gain plus, only if
 * needed, a latency-compensated peak limiter. Neither shifts the audio, so
 * voice/caption sync is preserved (ffmpeg's loudnorm was measured to shift
 * the track by ~0.1 s, so it is not used).
 * Video is stream-copied.
 */
export async function masterAudio(input: string, output: string) {
  const TARGET_I = -14;
  const MAX_TP = -1.5;
  const m = await run(FFMPEG, ["-hide_banner", "-nostats", "-i", input, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const tail = m.stderr.slice(m.stderr.lastIndexOf("Summary:"));
  const I = parseFloat(tail.match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? "NaN");
  const TP = parseFloat(tail.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1] ?? "NaN");
  const gain = Number.isFinite(I) ? Math.max(-20, Math.min(20, TARGET_I - I)) : 0;
  // peaks that the gain pushes over the ceiling are caught by a look-ahead limiter;
  // latency=1 makes the limiter compensate its own delay, so timing stays exact
  const needsLimiter = Number.isFinite(TP) && TP + gain > MAX_TP;
  const vdur = parseFloat(
    (await run(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration", "-of", "csv=p=0", input])).stdout,
  );
  // AAC encoding adds inter-sample peaks, so the sample-peak limit starts below the
  // true-peak ceiling and is lowered again if the encoded file still measures too hot
  let limitDb = MAX_TP - 1.0;
  let outTP = NaN;
  for (let attempt = 0; attempt < 3; attempt++) {
    const filter =
      `volume=${gain.toFixed(2)}dB` +
      (needsLimiter ? `,alimiter=limit=${Math.pow(10, limitDb / 20).toFixed(4)}:attack=5:release=60:level=disabled:latency=1` : "") +
      (Number.isFinite(vdur) ? `,atrim=end=${vdur.toFixed(4)}` : "");
    await run(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error", "-i", input,
      "-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy",
      "-af", filter, "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
      "-movflags", "+faststart", output,
    ]);
    const chk = await run(FFMPEG, ["-hide_banner", "-nostats", "-i", output, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]);
    const t2 = chk.stderr.slice(chk.stderr.lastIndexOf("Summary:"));
    outTP = parseFloat(t2.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1] ?? "NaN");
    if (!needsLimiter || !Number.isFinite(outTP) || outTP <= -1.2) break; // 0.2 dB below the QC ceiling
    limitDb -= outTP - MAX_TP + 0.2; // lower the limit by the measured overshoot
  }
  return { measuredLUFS: I, measuredTP: TP, gainDb: gain, limiter: needsLimiter, limitDb, outputTP: outTP };
}

export async function renderTimeline(input: unknown, opts: RenderOptions): Promise<RenderResult> {
  const log = opts.log ?? (() => {});
  const output = resolve(opts.output);
  const workDir = resolve(opts.workDir ?? join(dirname(output), ".cf-work", `job-${Date.now()}`));
  mkdirSync(workDir, { recursive: true });
  mkdirSync(dirname(output), { recursive: true });

  const prepared = await prepare(input, { assetsDir: opts.assetsDir, workDir, log });
  const tl = prepared.resolved;
  writeFileSync(join(workDir, "resolved.json"), JSON.stringify(tl, null, 2));
  for (const w of prepared.warnings) log(`ogohlantirish: ${w}`);

  const serveUrl = await serveUrlFor(prepared.publicDir, log);
  const inputProps = { tl };
  const browser = browserOptions();
  const composition = await selectComposition({ serveUrl, id: "Timeline", inputProps, ...browser });

  const frameRange: [number, number] = opts.scene ? sceneFrameRange(tl, opts.scene) : [0, tl.durationInFrames - 1];
  const raw = join(workDir, "raw.mp4");
  const t0 = Date.now();
  let lastPct = -1;
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: "h264",
    crf: opts.crf ?? 18,
    pixelFormat: "yuv420p",
    // limited-range BT.709 (yuv420p, not yuvj420p): what Instagram / YouTube / Telegram expect
    colorSpace: "bt709",
    audioCodec: "aac",
    audioBitrate: "192k",
    outputLocation: raw,
    frameRange,
    concurrency: opts.concurrency ?? 1,
    // all assets are local; no network access is needed during a render
    ...browser,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== lastPct) {
        lastPct = pct;
        log(`render ${pct}%`);
      }
    },
  });
  const renderMs = Date.now() - t0;

  // reference frames: middle of every scene in range + middle of every transition
  const consistency: QcCheck[] = [];
  if (opts.referenceCheck !== false) {
    log("etalon kadrlar bilan solishtirish");
    const refDir = join(workDir, "ref");
    mkdirSync(refDir, { recursive: true });
    const picks: { frame: number; scene: string }[] = [];
    for (const s of tl.scenes) {
      picks.push({ frame: s.from + Math.floor(s.durationInFrames * 0.6), scene: s.id });
      if (s.transitionFrames > 0) picks.push({ frame: s.from + Math.floor(s.transitionFrames / 2), scene: s.id });
    }
    const inRange = picks.filter((p) => p.frame >= frameRange[0] && p.frame <= frameRange[1]);
    const refs = [];
    for (const p of inRange) {
      const png = join(refDir, `f${p.frame}.png`);
      await renderStill({ serveUrl, composition, inputProps, frame: p.frame, output: png, ...browser });
      refs.push({ ...p, png });
    }
    consistency.push(...(await compareReferenceFrames(raw, refs, frameRange[0], tl.meta.fps)));
  }

  log("audio mastering (-14 LUFS)");
  const mastered = join(workDir, "master.mp4");
  await masterAudio(raw, mastered);
  if (existsSync(output)) rmSync(output);
  renameSync(mastered, output);

  return {
    output,
    prepared,
    frameRange,
    seconds: (frameRange[1] - frameRange[0] + 1) / tl.meta.fps,
    renderMs,
    consistency,
  };
}

/** Render single frames as PNG — used for visual review of a timeline without a full render. */
export async function renderStills(
  input: unknown,
  opts: { outDir: string; frames: number[] | "scene-mids"; assetsDir?: string; workDir?: string; log?: (m: string) => void },
) {
  const log = opts.log ?? (() => {});
  const outDir = resolve(opts.outDir);
  mkdirSync(outDir, { recursive: true });
  const workDir = resolve(opts.workDir ?? join(outDir, ".cf-work", `stills-${Date.now()}`));
  const prepared = await prepare(input, { assetsDir: opts.assetsDir, workDir, log });
  const tl: ResolvedTimeline = prepared.resolved;
  const serveUrl = await serveUrlFor(prepared.publicDir, log);
  const browser = browserOptions();
  const inputProps = { tl };
  const composition = await selectComposition({ serveUrl, id: "Timeline", inputProps, ...browser });
  const frames =
    opts.frames === "scene-mids"
      ? tl.scenes.map((s) => s.from + Math.min(s.durationInFrames - 1, Math.round(s.durationInFrames * 0.6)))
      : opts.frames;
  const files: string[] = [];
  for (const f of frames) {
    const file = join(outDir, `frame-${String(f).padStart(5, "0")}.png`);
    await renderStill({ serveUrl, composition, inputProps, frame: f, output: file, ...browser });
    files.push(file);
  }
  return files;
}
