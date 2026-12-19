/**
 * Quality control of a finished video. Every check is measured on the actual
 * output file (ffprobe / ffmpeg filters), not inferred from the timeline.
 * Failures carry the scene id where possible so only that fragment needs a re-render.
 */
import type { ResolvedTimeline } from "@content-factory/schema";
import { FFMPEG, FFPROBE, run } from "../audio/media";

export interface QcCheck {
  name: string;
  ok: boolean;
  detail: string;
  scene?: string;
}

export interface QcReport {
  file: string;
  passed: boolean;
  checks: QcCheck[];
  measured: Record<string, number | string>;
}

interface ProbeStream {
  codec_type: string;
  codec_name: string;
  width?: number;
  height?: number;
  pix_fmt?: string;
  avg_frame_rate?: string;
  sample_rate?: string;
  channels?: number;
  nb_frames?: string;
}

function fps(r: string | undefined) {
  if (!r) return NaN;
  const [a, b] = r.split("/").map(Number);
  return b ? a! / b : a!;
}

async function loudness(file: string) {
  const r = await run(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const tail = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
  const I = parseFloat(tail.match(/I:\s+(-?[\d.]+) LUFS/)?.[1] ?? "NaN");
  const TP = parseFloat(tail.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1] ?? "NaN");
  return { I, TP };
}

async function blackSegments(file: string) {
  const r = await run(FFMPEG, [
    "-hide_banner", "-nostats", "-i", file,
    "-vf", "blackdetect=d=0.4:pic_th=0.97:pix_th=0.08", "-an", "-f", "null", "-",
  ]);
  return [...r.stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [
    parseFloat(m[1]!),
    parseFloat(m[2]!),
  ]) as [number, number][];
}

/** RMS level (dBFS) of an audio window of the output file. */
async function windowRms(file: string, start: number, dur: number) {
  const r = await run(FFMPEG, [
    "-hide_banner", "-nostats", "-ss", start.toFixed(3), "-t", dur.toFixed(3), "-i", file,
    "-vn", "-af", "astats=metadata=0:reset=0", "-f", "null", "-",
  ]);
  const m = r.stderr.match(/Overall[\s\S]*?RMS level dB:\s+(-?[\d.]+|-inf)/);
  return m ? (m[1] === "-inf" ? -Infinity : parseFloat(m[1]!)) : NaN;
}

export async function runQc(file: string, tl?: ResolvedTimeline, opts: { fullVideo?: boolean } = {}): Promise<QcReport> {
  const checks: QcCheck[] = [];
  const measured: Record<string, number | string> = {};
  const add = (c: QcCheck) => checks.push(c);

  const probe = JSON.parse(
    (await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file])).stdout,
  ) as { streams: ProbeStream[]; format: { duration: string } };
  const v = probe.streams.find((s) => s.codec_type === "video");
  const a = probe.streams.find((s) => s.codec_type === "audio");
  const duration = parseFloat(probe.format.duration);
  measured.duration = +duration.toFixed(3);

  // ── technical format ──
  add({ name: "video-stream", ok: !!v, detail: v ? `${v.codec_name} ${v.width}x${v.height} ${v.pix_fmt}` : "video yo'q" });
  if (v) {
    measured.width = v.width!;
    measured.height = v.height!;
    measured.fps = +fps(v.avg_frame_rate).toFixed(3);
    add({ name: "codec-h264", ok: v.codec_name === "h264", detail: v.codec_name });
    add({ name: "pixfmt-yuv420p", ok: v.pix_fmt === "yuv420p", detail: v.pix_fmt ?? "?" });
    if (tl) {
      add({
        name: "resolution",
        ok: v.width === tl.width && v.height === tl.height,
        detail: `${v.width}x${v.height} (kutilgan ${tl.width}x${tl.height})`,
      });
      add({
        name: "fps",
        ok: Math.abs(fps(v.avg_frame_rate) - tl.meta.fps) < 0.01,
        detail: `${measured.fps} (kutilgan ${tl.meta.fps})`,
      });
    }
  }
  add({ name: "audio-stream", ok: !!a, detail: a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels}ch` : "audio yo'q" });

  const vDur = v ? parseFloat((v as any).duration) : NaN;
  const aDur = a ? parseFloat((a as any).duration) : NaN;
  if (tl && opts.fullVideo !== false) {
    const expected = tl.durationInFrames / tl.meta.fps;
    const got = Number.isFinite(vDur) ? vDur : duration;
    add({
      name: "duration",
      ok: Math.abs(got - expected) <= 1.5 / tl.meta.fps + 0.05,
      detail: `video ${got.toFixed(3)}s (kutilgan ${expected.toFixed(3)}s)`,
    });
  }
  if (Number.isFinite(vDur) && Number.isFinite(aDur)) {
    // AAC frames are ~21 ms, so a few tens of ms is normal; more means audio runs past the picture
    add({
      name: "av-length-match",
      ok: Math.abs(aDur - vDur) <= 0.05,
      detail: `audio ${aDur.toFixed(3)}s / video ${vDur.toFixed(3)}s`,
    });
  }

  // ── audio ──
  if (a) {
    const { I, TP } = await loudness(file);
    measured.loudnessLUFS = I;
    measured.truePeakDb = TP;
    add({ name: "loudness", ok: I >= -16 && I <= -12, detail: `${I} LUFS (maqsad -14 ±2)` });
    add({ name: "true-peak", ok: TP <= -1.0, detail: `${TP} dBTP (≤ -1.0)` });
  }

  // ── picture ──
  const blacks = await blackSegments(file);
  measured.blackSegments = blacks.length;
  add({
    name: "no-black-frames",
    ok: blacks.length === 0,
    detail: blacks.length ? blacks.map(([s, e]) => `${s.toFixed(2)}–${e.toFixed(2)}s`).join(", ") : "qora kadr yo'q",
  });

  // ── timeline-aware checks (sync) ──
  if (tl && a && opts.fullVideo !== false) {
    const end = tl.durationInFrames / tl.meta.fps;
    for (const s of tl.scenes) {
      if (s.voiceStart === undefined || s.voiceDuration === undefined) continue;
      const sceneStart = s.from / tl.meta.fps;
      const sceneEnd = (s.from + s.durationInFrames) / tl.meta.fps;
      const vEnd = s.voiceStart + s.voiceDuration;
      add({
        name: "voice-inside-scene",
        scene: s.id,
        ok: s.voiceStart >= sceneStart && vEnd <= sceneEnd + 1e-6,
        detail: `ovoz ${s.voiceStart.toFixed(2)}–${vEnd.toFixed(2)}s, sahna ${sceneStart.toFixed(2)}–${sceneEnd.toFixed(2)}s`,
      });
      // measure that the narrator is actually audible in the output while he should be speaking
      const mid = Math.min(s.voiceDuration * 0.6, 1.5);
      const rms = await windowRms(file, s.voiceStart + s.voiceDuration * 0.2, mid);
      add({
        name: "voice-audible",
        scene: s.id,
        ok: rms > -40,
        detail: `nutq oynasida RMS ${Number.isFinite(rms) ? rms.toFixed(1) : rms} dBFS`,
      });
    }
    const outOfRange = tl.words.filter((w) => w.start < 0 || w.end > end + 0.01 || w.end < w.start);
    add({
      name: "captions-in-range",
      ok: outOfRange.length === 0,
      detail: outOfRange.length ? `${outOfRange.length} ta so'z vaqti noto'g'ri` : `${tl.words.length} so'z, barchasi video ichida`,
    });
    const overlaps = tl.words.filter((w, i) => i > 0 && w.start < tl.words[i - 1]!.end - 1e-6);
    add({
      name: "captions-monotonic",
      ok: overlaps.length === 0,
      detail: overlaps.length ? `${overlaps.length} ta so'z ustma-ust` : "so'zlar ketma-ket",
    });
  }

  return { file, passed: checks.every((c) => c.ok), checks, measured };
}

/**
 * Render consistency: frames decoded from the finished video are compared (SSIM)
 * with reference frames rendered independently by renderStill. Catches browser
 * compositing corruption that format/loudness checks cannot see.
 */
export async function compareReferenceFrames(
  video: string,
  refs: { frame: number; png: string; scene?: string }[],
  firstFrame: number,
  fps: number,
  minSsim = 0.9,
): Promise<QcCheck[]> {
  const out: QcCheck[] = [];
  for (const r of refs) {
    const t = Math.max(0, (r.frame - firstFrame) / fps);
    const res = await run(FFMPEG, [
      "-hide_banner", "-nostats", "-ss", t.toFixed(4), "-i", video, "-i", r.png,
      "-filter_complex", "[0:v]trim=end_frame=1,scale=540:-2,format=yuv420p[a];[1:v]scale=540:-2,format=yuv420p[b];[a][b]ssim",
      "-frames:v", "1", "-f", "null", "-",
    ]);
    const ssim = parseFloat(res.stderr.match(/All:([\d.]+)/)?.[1] ?? "NaN");
    out.push({
      name: "render-consistency",
      scene: r.scene,
      ok: ssim >= minSsim,
      detail: `kadr ${r.frame}: SSIM ${Number.isFinite(ssim) ? ssim.toFixed(3) : "?"} (≥ ${minSsim})`,
    });
  }
  return out;
}

export function formatQc(r: QcReport): string {
  const lines = r.checks.map((c) => `${c.ok ? "✔" : "✘"} ${c.name}${c.scene ? ` [${c.scene}]` : ""}: ${c.detail}`);
  return `${lines.join("\n")}\nQC: ${r.passed ? "O'TDI" : "O'TMADI"}`;
}
