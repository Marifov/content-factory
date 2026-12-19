/**
 * Deterministic offline audio synthesis (music bed + sound effects).
 * Pure TypeScript DSP — no samples, no network, no licences to worry about.
 */
import { writeFileSync } from "node:fs";

export const SR = 48000;

export function writeWav(path: string, channels: Float32Array[], sampleRate = SR) {
  const n = channels[0]!.length;
  const ch = channels.length;
  const buf = Buffer.alloc(44 + n * ch * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * ch * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(ch, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * ch * 2, 28);
  buf.writeUInt16LE(ch * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, channels[c]![i]!));
      buf.writeInt16LE(Math.round(v * 32767), o);
      o += 2;
    }
  }
  writeFileSync(path, buf);
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** RBJ biquad, coefficients can be updated on the fly. */
class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0;
  x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  set(type: "lp" | "hp" | "bp", freq: number, q: number) {
    const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR;
    const cw = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0: number, b1: number, b2: number;
    if (type === "lp") { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; }
    else if (type === "hp") { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; }
    else { b0 = alpha; b1 = 0; b2 = -alpha; }
    const a0 = 1 + alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = (-2 * cw) / a0; this.a2 = (1 - alpha) / a0;
    return this;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function normalize(chs: Float32Array[], peakDb: number) {
  let peak = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]!));
  if (peak === 0) return;
  const g = Math.pow(10, peakDb / 20) / peak;
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i]! *= g;
}

/**
 * Music bed. `pulse`: pad + bass + kick + hats (energetic social). `ambient`: pad + soft bass.
 * Chord loop i–VI–III–VII in A minor (Am F C G).
 */
export function synthMusic(path: string, seconds: number, preset: "pulse" | "ambient", bpm: number, seed = 3) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const beat = 60 / bpm;
  const bar = beat * 4;
  const chords = [
    [57, 60, 64, 69], // Am
    [53, 57, 60, 65], // F
    [48, 55, 60, 64], // C
    [55, 59, 62, 67], // G
  ];
  const noise = rng(seed);
  const hatHp = new Biquad().set("hp", 7000, 0.7);
  const padLp = new Biquad().set("lp", 2400, 0.7);
  const padLpR = new Biquad().set("lp", 2400, 0.7);

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const barIdx = Math.floor(t / bar);
    const chord = chords[barIdx % 4]!;
    const tb = t - barIdx * bar; // time in bar

    // pad: two detuned voices per note, soft swell per bar
    const env = Math.min(1, tb / 0.35) * (0.75 + 0.25 * Math.cos((tb / bar) * Math.PI * 2));
    let pl = 0, pr = 0;
    for (const note of chord) {
      const f = midi(note);
      const ph1 = 2 * Math.PI * f * 1.003 * t;
      const ph2 = 2 * Math.PI * f * 0.997 * t;
      const v1 = Math.sin(ph1) + 0.32 * Math.sin(2 * ph1) + 0.14 * Math.sin(3 * ph1);
      const v2 = Math.sin(ph2) + 0.32 * Math.sin(2 * ph2) + 0.14 * Math.sin(3 * ph2);
      pl += v1 * 0.7 + v2 * 0.3;
      pr += v1 * 0.3 + v2 * 0.7;
    }
    pl = padLp.run(pl) * env * 0.05;
    pr = padLpR.run(pr) * env * 0.05;

    // bass: root an octave down, eighth-note pluck
    const eighth = beat / 2;
    const te = t % eighth;
    const bassF = midi(chord[0]! - 12);
    const bassEnv = preset === "pulse" ? Math.exp(-te * 9) : 0.6;
    const bass = (Math.sin(2 * Math.PI * bassF * t) + 0.25 * Math.sin(4 * Math.PI * bassF * t)) * bassEnv * 0.16;

    let drums = 0;
    if (preset === "pulse") {
      // kick on every beat
      const tk = t % beat;
      const kf = 45 + 85 * Math.exp(-tk * 28);
      const kphase = 2 * Math.PI * (45 * tk + (85 / 28) * (1 - Math.exp(-tk * 28)));
      drums += Math.sin(kphase) * Math.exp(-tk * 7) * 0.55 * (kf > 0 ? 1 : 0);
      // hats on the off-beats
      const th = (t + beat / 2) % beat;
      drums += hatHp.run(noise()) * Math.exp(-th * 55) * 0.12;
    }

    L[i] = pl + bass + drums;
    R[i] = pr + bass + drums;
  }

  // fades
  const fi = Math.min(n, Math.round(0.4 * SR));
  const fo = Math.min(n, Math.round(1.5 * SR));
  for (let i = 0; i < fi; i++) { const g = i / fi; L[i]! *= g; R[i]! *= g; }
  for (let i = 0; i < fo; i++) { const g = i / fo; L[n - 1 - i]! *= g; R[n - 1 - i]! *= g; }
  normalize([L, R], -3);
  writeWav(path, [L, R]);
}

export type SfxKind = "whoosh" | "impact" | "riser" | "click";

export function synthSfx(path: string, kind: SfxKind, seed = 11) {
  const dur = { whoosh: 0.75, impact: 1.2, riser: 1.6, click: 0.08 }[kind];
  const n = Math.ceil(dur * SR);
  const out = new Float32Array(n);
  const noise = rng(seed);
  const bp = new Biquad();
  const lp = new Biquad().set("lp", 900, 0.7);
  const hp = new Biquad();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const p = t / dur;
    let v = 0;
    if (kind === "whoosh") {
      if (i % 32 === 0) bp.set("bp", 350 + 3200 * Math.sin(Math.PI * p) ** 2, 1.4);
      v = bp.run(noise()) * Math.sin(Math.PI * p) ** 1.5 * 1.6;
    } else if (kind === "impact") {
      const ph = 2 * Math.PI * (34 * t + (40 / 9) * (1 - Math.exp(-t * 9)));
      v = Math.sin(ph) * Math.exp(-t * 3.2) + lp.run(noise()) * Math.exp(-t * 18) * 0.9;
    } else if (kind === "riser") {
      if (i % 32 === 0) hp.set("hp", 400 + 6000 * p * p, 0.8);
      const f = 180 + 900 * p * p;
      v = (hp.run(noise()) * 0.6 + Math.sin(2 * Math.PI * f * t) * 0.25) * p ** 2 * (p > 0.97 ? (1 - p) / 0.03 : 1);
    } else {
      v = Math.sin(2 * Math.PI * 2200 * t) * Math.exp(-t * 90);
    }
    out[i] = v;
  }
  normalize([out], -2);
  writeWav(path, [out, out.slice()]);
}
