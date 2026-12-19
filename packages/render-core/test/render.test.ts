/**
 * End-to-end render test (needs Chrome + ffmpeg + espeak-ng, ~1–2 min).
 * Run: npm run test:render
 *
 * Renders a short timeline that uses every layer type (including a user video
 * clip and an image made with ffmpeg), then measures the OUTPUT file:
 * format, QC, and actual pixel colours where we know what must be on screen.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FFMPEG, run } from "../src/audio/media";
import { renderTimeline } from "../src/pipeline/render";
import { runQc } from "../src/pipeline/qc";

const dir = mkdtempSync(join(tmpdir(), "cf-render-"));
const assets = join(dir, "assets");

async function pixel(file: string, t: number, x: number, y: number): Promise<[number, number, number]> {
  const r = await new Promise<Buffer>((resolve, reject) => {
    const p = spawn(FFMPEG, [
      "-v", "error", "-ss", t.toFixed(3), "-i", file, "-frames:v", "1",
      "-vf", `crop=8:8:${x - 4}:${y - 4},scale=1:1:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]);
    const chunks: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => chunks.push(c));
    p.on("close", (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error("ffmpeg pixel"))));
  });
  return [r[0]!, r[1]!, r[2]!];
}

const near = (a: number[], b: number[], tol = 28) => a.every((v, i) => Math.abs(v - b[i]!) <= tol);

test("full pipeline renders a real MP4 that passes QC", { timeout: 600_000 }, async () => {
  await run("mkdir", ["-p", assets]);
  // a user clip (solid green, 3 s, with a tone) and an image (solid magenta)
  await run(FFMPEG, [
    "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0x00C800:s=640x360:d=3:r=30",
    "-f", "lavfi", "-i", "sine=f=440:d=3", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
    join(assets, "clip.mp4"),
  ]);
  await run(FFMPEG, ["-y", "-v", "error", "-f", "lavfi", "-i", "color=c=0xC800C8:s=400x400", "-frames:v", "1", join(assets, "pic.png")]);
  const clipHash = createHash("sha256").update(readFileSync(join(assets, "clip.mp4"))).digest("hex");

  const timeline = {
    version: 1,
    meta: { title: "render test", format: "9:16", fps: 30 },
    style: { look: { vignette: 0, grain: 0, contrast: 1, saturation: 1 } },
    music: { preset: "ambient", volume: 0.3, duckTo: 0.1 },
    captions: { maxWordsPerPage: 3 },
    scenes: [
      {
        id: "one",
        voice: "Bir, ikki, uch.",
        background: { type: "solid", colors: ["#1040FF"], drift: false },
        sfx: [{ kind: "whoosh", at: 0.1 }],
        layers: [
          { id: "img", type: "image", src: "pic.png", x: 200, y: 200, width: 300, height: 300 },
          { id: "box", type: "shape", shape: "rect", x: 880, y: 200, width: 300, height: 300, fill: "#FFC83D" },
          { id: "t", type: "text", text: "SALOM", y: 900, size: 120, kinetic: { mode: "chars", preset: "pop" } },
          { id: "c", type: "counter", to: 100, y: 1150, size: 120 },
          { id: "p", type: "particles", count: 20 },
        ],
      },
      {
        id: "two",
        duration: 2,
        transition: { type: "slide", direction: "left", duration: 0.4 },
        background: { type: "solid", colors: ["#202020"], drift: false },
        layers: [{ id: "v", type: "video", src: "clip.mp4", y: 600, width: 1080, height: 608, fit: "cover", volume: 0.5 }],
      },
    ],
  };

  const out = join(dir, "out.mp4");
  const res = await renderTimeline(timeline, { output: out, assetsDir: assets, workDir: join(dir, "work") });
  assert.ok(statSync(out).size > 50_000);

  const tl = res.prepared.resolved;
  const report = await runQc(out, tl);
  report.checks.push(...res.consistency);
  assert.ok(res.consistency.length >= 3, "reference frames were compared");
  const failed = report.checks.filter((c) => !c.ok);
  assert.deepEqual(failed, [], JSON.stringify(failed, null, 2));
  assert.equal(report.measured.width, 1080);
  assert.equal(report.measured.height, 1920);

  // pixels: scene one — blue background, magenta image top-left, amber box top-right
  const one = tl.scenes[0]!;
  const tOne = (one.from + one.durationInFrames * 0.5) / 30;
  assert.ok(near(await pixel(out, tOne, 540, 1800), [0x10, 0x40, 0xff]), "blue background");
  assert.ok(near(await pixel(out, tOne, 200, 200), [0xc8, 0x00, 0xc8]), "image layer");
  assert.ok(near(await pixel(out, tOne, 880, 200), [0xff, 0xc8, 0x3d]), "shape layer");
  // scene two — the user's green clip is on screen
  const two = tl.scenes[1]!;
  const tTwo = (two.from + two.durationInFrames - 10) / 30;
  assert.ok(near(await pixel(out, tTwo, 540, 600), [0x00, 0xc8, 0x00]), "video layer");

  // original media is never modified
  assert.equal(createHash("sha256").update(readFileSync(join(assets, "clip.mp4"))).digest("hex"), clipHash);
});
