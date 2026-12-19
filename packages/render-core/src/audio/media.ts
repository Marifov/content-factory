import { spawn } from "node:child_process";

export interface RunResult {
  code: number;
  stdout: string;
  /** raw stdout bytes (for binary output such as rawvideo) */
  stdoutBuf: Buffer;
  stderr: string;
}

/** Run a binary with an argument array (never through a shell). */
export function run(cmd: string, args: string[], opts: { stdin?: string; allowFail?: boolean } = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let stderr = "";
    p.stdout.on("data", (d: Buffer) => out.push(d));
    p.stderr.on("data", (d) => (stderr += d));
    p.on("error", (e) => reject(new Error(`${cmd} ishga tushmadi: ${e.message}`)));
    p.on("close", (code) => {
      const stdoutBuf = Buffer.concat(out);
      const r = { code: code ?? -1, stdout: stdoutBuf.toString("utf8"), stdoutBuf, stderr };
      if (code !== 0 && !opts.allowFail) {
        reject(new Error(`${cmd} ${args.slice(0, 6).join(" ")} … xato (${code}):\n${stderr.slice(-1500)}`));
      } else resolve(r);
    });
    if (opts.stdin !== undefined) p.stdin.end(opts.stdin);
    else p.stdin.end();
  });
}

export const FFMPEG = process.env.CF_FFMPEG ?? "ffmpeg";
export const FFPROBE = process.env.CF_FFPROBE ?? "ffprobe";

export async function probeDuration(path: string): Promise<number> {
  const r = await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path]);
  const d = parseFloat(r.stdout.trim());
  if (!Number.isFinite(d)) throw new Error(`Davomiylikni aniqlab bo'lmadi: ${path}`);
  return d;
}

/** Non-silent segments [start, end] (seconds) using ffmpeg silencedetect. */
export async function speechSegments(path: string, noiseDb = -38, minSilence = 0.09): Promise<[number, number][]> {
  const total = await probeDuration(path);
  const r = await run(FFMPEG, [
    "-hide_banner", "-nostats", "-i", path,
    "-af", `silencedetect=noise=${noiseDb}dB:d=${minSilence}`,
    "-f", "null", "-",
  ]);
  const silences: [number, number][] = [];
  let curStart: number | null = null;
  for (const line of r.stderr.split("\n")) {
    const s = line.match(/silence_start: ([\d.]+)/);
    const e = line.match(/silence_end: ([\d.]+)/);
    if (s) curStart = parseFloat(s[1]!);
    if (e && curStart !== null) {
      silences.push([curStart, parseFloat(e[1]!)]);
      curStart = null;
    }
  }
  if (curStart !== null) silences.push([curStart, total]);
  const segs: [number, number][] = [];
  let pos = 0;
  for (const [s, e] of silences) {
    if (s - pos > 0.03) segs.push([pos, s]);
    pos = e;
  }
  if (total - pos > 0.03) segs.push([pos, total]);
  return segs;
}
