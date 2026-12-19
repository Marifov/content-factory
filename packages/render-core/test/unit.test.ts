/** Fast tests — no browser. Run: npm test */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, symlinkSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sampleTrack, duckedGain, layerMotion, mulberry32 } from "../src/remotion/anim";
import { buildPages } from "../src/remotion/Captions";
import { alignWords, phrases, splitWords, checkEspeak } from "../src/audio/voice";
import { synthMusic, synthSfx } from "../src/audio/synth";
import { probeDuration } from "../src/audio/media";
import { prepare } from "../src/pipeline/prepare";

const tmp = () => mkdtempSync(join(tmpdir(), "cf-test-"));

test("keyframe track: hold, interpolate, ease", () => {
  const tr = {
    prop: "x" as const,
    keyframes: [
      { t: 1, v: 0, ease: "linear" as const },
      { t: 2, v: 100, ease: "linear" as const },
    ],
  };
  assert.equal(sampleTrack(tr, 0), 0);
  assert.equal(sampleTrack(tr, 1.5), 50);
  assert.equal(sampleTrack(tr, 9), 100);
});

test("enter motion starts hidden and comes to rest", () => {
  const enter = { type: "slideUp" as const, delay: 0, duration: 0.5, distance: 100 };
  const start = layerMotion(enter, undefined, 0, 90, 30);
  const end = layerMotion(enter, undefined, 60, 90, 30);
  assert.equal(start.dy, 100);
  assert.equal(start.opacity, 0);
  assert.ok(Math.abs(end.dy) < 0.5);
  assert.equal(end.opacity, 1);
});

test("exit motion ends hidden at the last frame", () => {
  const exit = { type: "fade" as const, delay: 0, duration: 0.5, distance: 0 };
  assert.equal(layerMotion(undefined, exit, 0, 90, 30).opacity, 1);
  assert.ok(layerMotion(undefined, exit, 90, 90, 30).opacity < 0.01);
});

test("audio ducking: full gain outside speech, ducked inside, smooth ramps", () => {
  const w: [number, number][] = [[2, 4]];
  assert.equal(duckedGain(0, w, 0.3, 0.1), 0.3);
  assert.equal(duckedGain(3, w, 0.3, 0.1), 0.1);
  const mid = duckedGain(4.15, w, 0.3, 0.1); // inside the 300 ms release
  assert.ok(mid > 0.1 && mid < 0.3);
  assert.equal(duckedGain(5, w, 0.3, 0.1), 0.3);
});

test("PRNG is deterministic", () => {
  const a = mulberry32(5), b = mulberry32(5);
  for (let i = 0; i < 10; i++) assert.equal(a(), b());
});

test("phrases split at punctuation; words snap to measured speech segments", () => {
  const text = "Bitta brif yozasiz. Tayyor video olasiz.";
  assert.deepEqual(phrases(splitWords(text)).map((p) => p.length), [3, 3]);
  const { words, timing } = alignWords(text, [[0.1, 1.0], [1.5, 2.4]], 2.5);
  assert.equal(timing, "segment-aligned");
  assert.equal(words.length, 6);
  assert.equal(words[0]!.start, 0.1);
  assert.ok(Math.abs(words[2]!.end - 1.0) < 1e-9);
  assert.equal(words[3]!.start, 1.5);
  // mismatch → falls back and SAYS so
  assert.equal(alignWords(text, [[0, 2]], 2).timing, "proportional");
});

test("caption pages break at sentence ends and respect max words", () => {
  const words = ["Bir", "ikki", "uch", "to‘rt.", "Besh"].map((text, i) => ({ text, start: i, end: i + 0.8 }));
  const pages = buildPages(words, 3);
  assert.deepEqual(pages.map((p) => p.words.length), [3, 1, 1]);
  for (let i = 1; i < pages.length; i++) assert.ok(pages[i - 1]!.end <= pages[i]!.start + 1e-9);
});

test("synthesised music and sfx are valid audio of the right length", async () => {
  const d = tmp();
  synthMusic(join(d, "m.wav"), 3, "pulse", 120);
  synthSfx(join(d, "w.wav"), "whoosh");
  assert.ok(Math.abs((await probeDuration(join(d, "m.wav"))) - 3) < 0.01);
  assert.ok((await probeDuration(join(d, "w.wav"))) > 0.5);
});

const base = (extra: object = {}) => ({
  version: 1,
  meta: { title: "t" },
  music: { preset: "none" },
  voice: { engine: "none" },
  ...extra,
});

test("prepare: scene timing with transitions overlapping", async () => {
  const p = await prepare(
    base({
      scenes: [
        { id: "a", duration: 2 },
        { id: "b", duration: 3, transition: { type: "fade", duration: 0.5 } },
      ],
    }),
    { workDir: tmp() },
  );
  const [a, b] = p.resolved.scenes;
  assert.equal(a!.durationInFrames, 60);
  assert.equal(b!.transitionFrames, 15);
  assert.equal(b!.from, 45);
  assert.equal(p.resolved.durationInFrames, 45 + 90);
  assert.equal(p.resolved.width, 1080);
  assert.equal(p.resolved.height, 1920);
});

test("prepare: assets are copied, originals untouched, symlink escape is refused", async () => {
  const assets = tmp();
  writeFileSync(join(assets, "a.png"), "x");
  const outside = tmp();
  writeFileSync(join(outside, "secret.png"), "s");
  symlinkSync(join(outside, "secret.png"), join(assets, "link.png"));

  const tl = (src: string) =>
    base({ scenes: [{ id: "s", duration: 1, layers: [{ id: "i", type: "image", src }] }] });

  const work = tmp();
  await prepare(tl("a.png"), { workDir: work, assetsDir: assets });
  assert.ok(existsSync(join(work, "public", "assets", "a.png")));
  assert.ok(existsSync(join(assets, "a.png")));

  await assert.rejects(prepare(tl("link.png"), { workDir: tmp(), assetsDir: assets }), /tashqariga/);
  await assert.rejects(prepare(tl("missing.png"), { workDir: tmp(), assetsDir: assets }), /topilmadi/);
});

test("prepare: real voice extends scenes and produces in-range word timings", async (t) => {
  if (!(await checkEspeak())) return t.skip("espeak-ng o'rnatilmagan");
  const p = await prepare(
    {
      version: 1,
      meta: { title: "v" },
      music: { preset: "none" },
      scenes: [
        { id: "a", voice: "Salom. Bu sinov.", duration: 0.6 },
        { id: "b", voice: "Ikkinchi sahna.", transition: { type: "fade", duration: 0.4 } },
      ],
    },
    { workDir: tmp() },
  );
  const tl = p.resolved;
  assert.ok(p.warnings.some((w) => w.includes("uzaytirildi")));
  const end = tl.durationInFrames / tl.meta.fps;
  assert.equal(tl.words.length, 5);
  for (const w of tl.words) assert.ok(w.start >= 0 && w.end <= end && w.end > w.start);
  const a = tl.scenes[0]!;
  const b = tl.scenes[1]!;
  // voice of scene a ends before the transition into b starts
  assert.ok(a.voiceStart! + a.voiceDuration! <= b.from / tl.meta.fps + 1e-6);
});
