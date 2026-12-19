/**
 * Browser-side resolver for the live Player preview (no Node, no audio files).
 * Voice length is ESTIMATED from word count and speed; the final render
 * measures the real narrator audio. The UI labels the preview accordingly.
 */
import { FORMAT_SIZE, validateTimeline, type ResolvedScene, type ResolvedTimeline, type WordTiming } from "@content-factory/schema";

function estimateVoice(text: string, wpm: number) {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const sec = (words.length / wpm) * 60 + (text.match(/[.,!?;:]/g)?.length ?? 0) * 0.25;
  return { words, sec: Math.max(0.6, sec) };
}

export function previewResolve(input: unknown): ResolvedTimeline {
  const tl = validateTimeline(input);
  const fps = tl.meta.fps;
  const { width, height } = FORMAT_SIZE[tl.meta.format];
  const wpm = tl.voice.engine === "voicelab" ? 140 : tl.voice.speed;
  const est = tl.scenes.map((s) => (s.voice ? estimateVoice(s.voice, wpm) : null));
  const durF = tl.scenes.map((s, i) => {
    const v = est[i];
    const d = s.duration ?? (v ? s.voiceDelay + v.sec + s.padding : 1);
    return Math.max(1, Math.round(Math.max(d, v ? s.voiceDelay + v.sec + 0.15 : 0) * fps));
  });
  const trF = tl.scenes.map((s, i) =>
    i === 0 || !s.transition || s.transition.type === "none" ? 0 : Math.max(1, Math.round(s.transition.duration * fps)),
  );
  for (let i = 1; i < trF.length; i++) trF[i] = Math.max(0, Math.min(trF[i]!, Math.min(durF[i - 1]!, durF[i]!) - 1));

  const scenes: ResolvedScene[] = [];
  const words: WordTiming[] = [];
  const speechWindows: [number, number][] = [];
  tl.scenes.forEach((s, i) => {
    const from = i === 0 ? 0 : scenes[i - 1]!.from + scenes[i - 1]!.durationInFrames - trF[i]!;
    const rs: ResolvedScene = { ...s, from, durationInFrames: durF[i]!, transitionFrames: trF[i]! };
    const v = est[i];
    if (v) {
      const start = (from + Math.round(s.voiceDelay * fps)) / fps;
      const per = v.sec / Math.max(1, v.words.length);
      v.words.forEach((w, k) => words.push({ text: w, start: start + k * per, end: start + (k + 1) * per }));
      speechWindows.push([start, start + v.sec]);
      rs.voiceStart = start;
      rs.voiceDuration = v.sec;
    }
    scenes.push(rs);
  });
  const last = scenes[scenes.length - 1]!;
  const { scenes: _s, ...rest } = tl;
  return {
    ...rest,
    width,
    height,
    durationInFrames: last.from + last.durationInFrames,
    scenes,
    words,
    sfxAssets: [],
    speechWindows,
  };
}
