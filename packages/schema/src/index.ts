/**
 * CONTENT FACTORY — Timeline JSON contract (v1).
 *
 * This is the ONLY format AI agents (Claude / ChatGPT / Gemini) may hand to the
 * render engine. It is pure data: every object is `.strict()` (unknown keys are
 * rejected), every layer type is an explicit enum, strings that point at files
 * are sandboxed asset paths. Nothing in a timeline is ever evaluated as code.
 */
import { z } from "zod";

// ───────────────────────── primitives ─────────────────────────

export const Color = z
  .string()
  .regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "rang #RRGGBB yoki #RRGGBBAA bo'lishi kerak");

/** Seconds, relative to the owning scene (or the whole video where stated). */
export const Seconds = z.number().finite().min(0).max(3600);

export const Id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_-]{0,47}$/, "id: kichik harf, raqam, _ va - (1–48 belgi)");

/**
 * Asset path relative to the project's asset folder. No protocol, no absolute
 * path, no parent traversal — the renderer only ever reads inside the sandbox.
 */
export const AssetPath = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/, "asset yo'li faqat nisbiy bo'lishi kerak")
  .refine((p) => !p.split("/").includes(".."), "asset yo'lida '..' bo'lishi mumkin emas");

export const EasingName = z.enum([
  "linear",
  "easeIn",
  "easeOut",
  "easeInOut",
  "backOut",
  "expoOut",
]);

export const FontFamily = z.enum(["Inter Display", "Montserrat"]);

// ───────────────────────── animation ─────────────────────────

export const SpringConfig = z
  .object({
    damping: z.number().min(1).max(200).default(14),
    stiffness: z.number().min(1).max(1000).default(140),
    mass: z.number().min(0.1).max(10).default(1),
  })
  .strict();

export const Keyframe = z
  .object({
    /** time in seconds, relative to the layer start */
    t: Seconds,
    v: z.number().finite(),
    /** easing used when travelling FROM the previous keyframe TO this one */
    ease: EasingName.default("easeInOut"),
  })
  .strict();

export const AnimatableProp = z.enum([
  "x",
  "y",
  "scale",
  "rotate",
  "opacity",
  "blur",
  "progress",
  "glow",
]);

export const Track = z
  .object({
    prop: AnimatableProp,
    keyframes: z.array(Keyframe).min(1).max(64),
  })
  .strict()
  .refine(
    (t) => t.keyframes.every((k, i, a) => i === 0 || k.t >= a[i - 1]!.t),
    "keyframe vaqtlari o'sish tartibida bo'lishi kerak",
  );

export const MotionPreset = z.enum([
  "none",
  "fade",
  "slideUp",
  "slideDown",
  "slideLeft",
  "slideRight",
  "pop",
  "blurIn",
  "zoomIn",
  "maskUp",
]);

export const Motion = z
  .object({
    type: MotionPreset,
    delay: Seconds.default(0),
    duration: z.number().min(0.05).max(5).default(0.6),
    /** if set, the motion is driven by a physical spring instead of an easing curve */
    spring: SpringConfig.optional(),
    distance: z.number().min(0).max(2000).default(140),
  })
  .strict();

export const Glow = z
  .object({ color: Color, radius: z.number().min(0).max(200).default(30) })
  .strict();

// ───────────────────────── layers ─────────────────────────

const LayerBase = {
  id: Id,
  start: Seconds.default(0),
  /** defaults to "until the end of the scene" */
  duration: Seconds.optional(),
  x: z.number().min(-4000).max(8000).optional(),
  y: z.number().min(-4000).max(8000).optional(),
  anchor: z.enum(["center", "top", "bottom", "left", "right", "topLeft"]).default("center"),
  opacity: z.number().min(0).max(1).default(1),
  scale: z.number().min(0).max(20).default(1),
  rotate: z.number().min(-3600).max(3600).default(0),
  enter: Motion.optional(),
  exit: Motion.optional(),
  tracks: z.array(Track).max(16).default([]),
  glow: Glow.optional(),
};

export const Kinetic = z
  .object({
    mode: z.enum(["words", "chars", "lines"]),
    preset: MotionPreset.default("slideUp"),
    stagger: z.number().min(0).max(2).default(0.06),
    duration: z.number().min(0.05).max(3).default(0.5),
    spring: SpringConfig.optional(),
  })
  .strict();

export const TextLayer = z
  .object({
    ...LayerBase,
    type: z.literal("text"),
    text: z.string().min(1).max(400),
    font: FontFamily.optional(),
    size: z.number().min(8).max(600).default(72),
    weight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800), z.literal(900)]).default(800),
    color: Color.optional(),
    align: z.enum(["left", "center", "right"]).default("center"),
    maxWidth: z.number().min(50).max(4000).default(940),
    lineHeight: z.number().min(0.6).max(3).default(1.08),
    letterSpacing: z.number().min(-0.2).max(1).default(-0.01),
    uppercase: z.boolean().default(false),
    /** zero-based indices of words drawn in the accent colour */
    highlightWords: z.array(z.number().int().min(0).max(200)).max(50).default([]),
    highlightColor: Color.optional(),
    background: z
      .object({
        color: Color,
        padX: z.number().min(0).max(200).default(28),
        padY: z.number().min(0).max(200).default(14),
        radius: z.number().min(0).max(400).default(18),
      })
      .strict()
      .optional(),
    kinetic: Kinetic.optional(),
  })
  .strict();

export const ShapeLayer = z
  .object({
    ...LayerBase,
    type: z.literal("shape"),
    shape: z.enum(["rect", "circle", "ring", "line"]),
    width: z.number().min(0).max(8000).default(200),
    height: z.number().min(0).max(8000).default(200),
    radius: z.number().min(0).max(4000).default(0),
    fill: Color.optional(),
    gradient: z
      .object({ from: Color, to: Color, angle: z.number().min(-360).max(360).default(135) })
      .strict()
      .optional(),
    stroke: Color.optional(),
    strokeWidth: z.number().min(0).max(200).default(0),
    /** 0..1 — how much of a line / ring is drawn (animate with a `progress` track) */
    progress: z.number().min(0).max(1).default(1),
  })
  .strict();

const MediaFit = z.enum(["cover", "contain"]);

export const ImageLayer = z
  .object({
    ...LayerBase,
    type: z.literal("image"),
    src: AssetPath,
    width: z.number().min(1).max(8000).default(1080),
    height: z.number().min(1).max(8000).default(1920),
    fit: MediaFit.default("cover"),
    radius: z.number().min(0).max(4000).default(0),
    /** Ken Burns: scale from → to over the layer lifetime */
    kenBurns: z.object({ from: z.number().min(0.5).max(4), to: z.number().min(0.5).max(4) }).strict().optional(),
  })
  .strict();

export const VideoLayer = z
  .object({
    ...LayerBase,
    type: z.literal("video"),
    src: AssetPath,
    width: z.number().min(1).max(8000).default(1080),
    height: z.number().min(1).max(8000).default(1920),
    fit: MediaFit.default("cover"),
    radius: z.number().min(0).max(4000).default(0),
    /** seconds skipped at the beginning of the source clip (original file is never modified) */
    trimStart: Seconds.default(0),
    volume: z.number().min(0).max(2).default(1),
    muted: z.boolean().default(false),
  })
  .strict();

export const CounterLayer = z
  .object({
    ...LayerBase,
    type: z.literal("counter"),
    from: z.number().finite().default(0),
    to: z.number().finite(),
    countDuration: z.number().min(0.1).max(30).default(1.2),
    decimals: z.number().int().min(0).max(4).default(0),
    prefix: z.string().max(12).default(""),
    suffix: z.string().max(12).default(""),
    font: FontFamily.optional(),
    size: z.number().min(8).max(800).default(160),
    weight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800), z.literal(900)]).default(900),
    color: Color.optional(),
  })
  .strict();

export const ParticlesLayer = z
  .object({
    ...LayerBase,
    type: z.literal("particles"),
    count: z.number().int().min(1).max(400).default(60),
    color: Color.optional(),
    minSize: z.number().min(0.5).max(80).default(2),
    maxSize: z.number().min(0.5).max(120).default(7),
    /** pixels per second, upward drift */
    speed: z.number().min(0).max(2000).default(40),
    seed: z.number().int().min(0).max(1_000_000).default(7),
  })
  .strict();

export const Layer = z.discriminatedUnion("type", [
  TextLayer,
  ShapeLayer,
  ImageLayer,
  VideoLayer,
  CounterLayer,
  ParticlesLayer,
]);

// ───────────────────────── scenes ─────────────────────────

export const Background = z
  .object({
    type: z.enum(["solid", "linear", "radial"]).default("linear"),
    colors: z.array(Color).min(1).max(5),
    angle: z.number().min(-360).max(360).default(160),
    /** slow drift of the gradient over the scene */
    drift: z.boolean().default(true),
  })
  .strict();

export const Transition = z
  .object({
    type: z.enum(["none", "fade", "slide", "wipe", "zoom"]),
    direction: z.enum(["left", "right", "up", "down"]).default("up"),
    duration: z.number().min(0.1).max(2).default(0.5),
  })
  .strict();

export const SfxKind = z.enum(["whoosh", "impact", "riser", "click"]);

export const Scene = z
  .object({
    id: Id,
    /** if omitted, the scene lasts as long as its voice line + `padding` */
    duration: z.number().min(0.5).max(600).optional(),
    padding: z.number().min(0).max(10).default(0.6),
    background: Background.optional(),
    /** line spoken by the narrator in this scene (also becomes the subtitles) */
    voice: z.string().min(1).max(1200).optional(),
    /** delay before the voice line starts, seconds from scene start */
    voiceDelay: Seconds.default(0.25),
    /** transition INTO this scene from the previous one */
    transition: Transition.optional(),
    sfx: z.array(z.object({ kind: SfxKind, at: Seconds }).strict()).max(20).default([]),
    layers: z.array(Layer).max(80).default([]),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.duration === undefined && s.voice === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "sahnada `duration` yoki `voice` bo'lishi kerak" });
    }
    const seen = new Set<string>();
    for (const l of s.layers) {
      if (seen.has(l.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `qatlam id takrorlangan: ${l.id}` });
      seen.add(l.id);
    }
  });

// ───────────────────────── timeline ─────────────────────────

export const Format = z.enum(["9:16", "1:1", "16:9"]);

export const FORMAT_SIZE: Record<z.infer<typeof Format>, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};

export const Look = z
  .object({
    contrast: z.number().min(0.5).max(1.6).default(1.05),
    saturation: z.number().min(0).max(2).default(1.08),
    brightness: z.number().min(0.5).max(1.5).default(1),
    vignette: z.number().min(0).max(1).default(0.35),
    grain: z.number().min(0).max(1).default(0.06),
  })
  .strict();

export const Style = z
  .object({
    font: FontFamily.default("Inter Display"),
    textColor: Color.default("#FFFFFF"),
    primary: Color.default("#2F6BFF"),
    accent: Color.default("#FFC83D"),
    look: Look.default({}),
  })
  .strict();

export const MusicConfig = z
  .object({
    preset: z.enum(["none", "pulse", "ambient"]).default("pulse"),
    bpm: z.number().min(60).max(180).default(112),
    /** linear gain of the music bed when nobody speaks */
    volume: z.number().min(0).max(1).default(0.32),
    /** linear gain while the narrator speaks (audio ducking) */
    duckTo: z.number().min(0).max(1).default(0.1),
  })
  .strict();

export const VoiceConfig = z
  .object({
    /**
     * `espeak-ng`: offline, free, robotic (always available).
     * `voicelab`: production Uzbek narrator, needs VOICELAB_* env vars.
     */
    engine: z.enum(["espeak-ng", "voicelab", "none"]).default("espeak-ng"),
    /** VoiceLab voice id (falls back to VOICELAB_VOICE_ID) */
    voiceId: z.string().max(100).optional(),
    language: z.enum(["uz", "ru", "en"]).default("uz"),
    /** words per minute */
    speed: z.number().int().min(80).max(260).default(150),
    pitch: z.number().int().min(0).max(99).default(40),
    volume: z.number().min(0).max(2).default(1),
  })
  .strict();

export const CaptionConfig = z
  .object({
    enabled: z.boolean().default(true),
    maxWordsPerPage: z.number().int().min(1).max(12).default(4),
    /** vertical centre of the caption block, in px from the top */
    y: z.number().min(0).max(4000).default(1500),
    size: z.number().min(16).max(200).default(64),
    activeColor: Color.optional(),
    uppercase: z.boolean().default(false),
  })
  .strict();

export const Timeline = z
  .object({
    version: z.literal(1),
    meta: z
      .object({
        title: z.string().min(1).max(160),
        format: Format.default("9:16"),
        fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]).default(30),
        /** brand profile id (Brand Memory, M2). Informational in M0. */
        brand: Id.optional(),
      })
      .strict(),
    style: Style.default({}),
    music: MusicConfig.default({}),
    voice: VoiceConfig.default({}),
    captions: CaptionConfig.default({}),
    scenes: z.array(Scene).min(1).max(60),
  })
  .strict()
  .superRefine((t, ctx) => {
    const seen = new Set<string>();
    for (const s of t.scenes) {
      if (seen.has(s.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `sahna id takrorlangan: ${s.id}` });
      seen.add(s.id);
    }
  });

export type TimelineInput = z.input<typeof Timeline>;
export type TimelineT = z.output<typeof Timeline>;
export type SceneT = z.output<typeof Scene>;
export type LayerT = z.output<typeof Layer>;
export type MotionT = z.output<typeof Motion>;
export type TrackT = z.output<typeof Track>;
export type StyleT = z.output<typeof Style>;
export type BackgroundT = z.output<typeof Background>;
export type TransitionT = z.output<typeof Transition>;

// ───────────────────────── resolved (engine-internal) ─────────────────────────

export interface WordTiming {
  text: string;
  /** seconds from the start of the whole video */
  start: number;
  end: number;
}

export interface ResolvedScene extends SceneT {
  /** frame where the scene's own content starts (transitions overlap the previous scene) */
  from: number;
  durationInFrames: number;
  /** overlap with the previous scene, in frames */
  transitionFrames: number;
  voiceAsset?: string;
  voiceStart?: number;
  voiceDuration?: number;
}

export interface ResolvedTimeline extends Omit<TimelineT, "scenes"> {
  width: number;
  height: number;
  durationInFrames: number;
  scenes: ResolvedScene[];
  words: WordTiming[];
  musicAsset?: string;
  sfxAssets: { kind: z.infer<typeof SfxKind>; asset: string; at: number }[];
  /** [start, end] seconds where the narrator is speaking — drives audio ducking */
  speechWindows: [number, number][];
}

// ───────────────────────── validation ─────────────────────────

export class TimelineValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Timeline yaroqsiz:\n  - ${issues.join("\n  - ")}`);
    this.name = "TimelineValidationError";
  }
}

/** Parse untrusted JSON (e.g. produced by an AI agent). Throws a readable error. */
export function validateTimeline(input: unknown): TimelineT {
  const res = Timeline.safeParse(input);
  if (!res.success) {
    throw new TimelineValidationError(
      res.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    );
  }
  return res.data;
}
