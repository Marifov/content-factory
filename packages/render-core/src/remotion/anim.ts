import { Easing, interpolate, spring } from "remotion";
import type { MotionT, TrackT } from "@content-factory/schema";

type EasingName = "linear" | "easeIn" | "easeOut" | "easeInOut" | "backOut" | "expoOut";

export const EASINGS: Record<EasingName, (t: number) => number> = {
  linear: Easing.linear,
  easeIn: Easing.in(Easing.cubic),
  easeOut: Easing.out(Easing.cubic),
  easeInOut: Easing.inOut(Easing.cubic),
  backOut: Easing.out(Easing.back(1.7)),
  expoOut: Easing.out(Easing.exp),
};

/** Sample a keyframe track at `t` seconds (layer-local). Holds first/last value outside the range. */
export function sampleTrack(track: TrackT, t: number): number {
  const k = track.keyframes;
  if (k.length === 1 || t <= k[0]!.t) return k[0]!.v;
  for (let i = 1; i < k.length; i++) {
    const a = k[i - 1]!;
    const b = k[i]!;
    if (t <= b.t) {
      if (b.t === a.t) return b.v;
      const p = (t - a.t) / (b.t - a.t);
      return a.v + (b.v - a.v) * EASINGS[b.ease](p);
    }
  }
  return k[k.length - 1]!.v;
}

export interface MotionState {
  dx: number;
  dy: number;
  scale: number;
  opacity: number;
  blur: number;
  /** 0 = fully revealed, 1 = fully hidden below its mask (maskUp only) */
  maskOffset: number;
}

export const IDENTITY: MotionState = { dx: 0, dy: 0, scale: 1, opacity: 1, blur: 0, maskOffset: 0 };

/** progress 0→1 of a motion whose clock starts at `startFrame` */
function motionProgress(m: MotionT, frame: number, startFrame: number, fps: number): number {
  const f = frame - startFrame;
  if (f <= 0) return 0;
  const durFrames = Math.max(1, Math.round(m.duration * fps));
  if (m.spring) {
    return spring({ frame: f, fps, config: m.spring, durationInFrames: durFrames });
  }
  // presets that should overshoot get a back-out curve even without a spring
  const ease = m.type === "pop" ? EASINGS.backOut : EASINGS.expoOut;
  return interpolate(f, [0, durFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease,
  });
}

/** State of an element for preset `type` at progress p (1 = at rest). */
export function presetState(type: MotionT["type"], p: number, distance: number): MotionState {
  const q = 1 - p;
  const fadeIn = Math.min(1, Math.max(0, p * 1.6));
  switch (type) {
    case "none":
      return IDENTITY;
    case "fade":
      return { ...IDENTITY, opacity: p };
    case "slideUp":
      return { ...IDENTITY, dy: distance * q, opacity: fadeIn };
    case "slideDown":
      return { ...IDENTITY, dy: -distance * q, opacity: fadeIn };
    case "slideLeft":
      return { ...IDENTITY, dx: distance * q, opacity: fadeIn };
    case "slideRight":
      return { ...IDENTITY, dx: -distance * q, opacity: fadeIn };
    case "pop":
      return { ...IDENTITY, scale: Math.max(0, p), opacity: Math.min(1, Math.max(0, p * 3)) };
    case "blurIn":
      return { ...IDENTITY, blur: 24 * q, scale: 1 + 0.08 * q, opacity: fadeIn };
    case "zoomIn":
      return { ...IDENTITY, scale: 1 + 0.45 * q, opacity: fadeIn };
    case "maskUp":
      return { ...IDENTITY, maskOffset: Math.max(0, q) };
  }
}

export function combine(a: MotionState, b: MotionState): MotionState {
  return {
    dx: a.dx + b.dx,
    dy: a.dy + b.dy,
    scale: a.scale * b.scale,
    opacity: a.opacity * b.opacity,
    blur: a.blur + b.blur,
    maskOffset: Math.max(a.maskOffset, b.maskOffset),
  };
}

/**
 * Enter + exit state of a layer.
 * @param frame layer-local frame
 * @param durationFrames layer lifetime in frames
 */
export function layerMotion(
  enter: MotionT | undefined,
  exit: MotionT | undefined,
  frame: number,
  durationFrames: number,
  fps: number,
): MotionState {
  let s = IDENTITY;
  if (enter && enter.type !== "none") {
    const p = motionProgress(enter, frame, Math.round(enter.delay * fps), fps);
    s = combine(s, presetState(enter.type, p, enter.distance));
  }
  if (exit && exit.type !== "none") {
    const exitStart = durationFrames - Math.round((exit.duration + exit.delay) * fps);
    const p = motionProgress(exit, frame, exitStart, fps);
    // exit plays the preset backwards: at p=1 the element is gone
    s = combine(s, presetState(exit.type, 1 - p, exit.distance));
  }
  return s;
}

/** Deterministic PRNG so every render of the same timeline is identical. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Music gain at time t (seconds) with ducking under speech windows.
 * Smooth 150 ms attack before speech and 300 ms release after it.
 */
export function duckedGain(
  t: number,
  windows: [number, number][],
  base: number,
  ducked: number,
  attack = 0.15,
  release = 0.3,
): number {
  let amount = 0; // 0 = no duck, 1 = fully ducked
  for (const [s, e] of windows) {
    let a = 0;
    if (t >= s && t <= e) a = 1;
    else if (t < s && t > s - attack) a = 1 - (s - t) / attack;
    else if (t > e && t < e + release) a = 1 - (t - e) / release;
    if (a > amount) amount = a;
  }
  return base + (ducked - base) * amount;
}
