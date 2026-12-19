import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ResolvedTimeline, WordTiming } from "@content-factory/schema";
import { fontStack } from "./context";

export interface CaptionPage {
  words: WordTiming[];
  start: number;
  end: number;
}

/** Group word timings into short pages; never crosses a sentence end or a pause longer than 0.6 s. */
export function buildPages(words: WordTiming[], maxWords: number): CaptionPage[] {
  const pages: CaptionPage[] = [];
  let cur: WordTiming[] = [];
  const flush = () => {
    if (cur.length) pages.push({ words: cur, start: cur[0]!.start, end: cur[cur.length - 1]!.end });
    cur = [];
  };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (cur.length && prev && w.start - prev.end > 0.6) flush();
    cur.push(w);
    if (cur.length >= maxWords || /[.!?…:]$/.test(w.text)) flush();
  });
  flush();
  // hold each page until the next one starts (max +0.5 s) so captions do not flicker
  for (let i = 0; i < pages.length; i++) {
    const next = pages[i + 1];
    const holdUntil = pages[i]!.end + 0.5;
    pages[i]!.end = next ? Math.min(next.start, holdUntil) : holdUntil;
  }
  return pages;
}

export const Captions: React.FC<{ tl: ResolvedTimeline }> = ({ tl }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cfg = tl.captions;
  const pages = React.useMemo(() => buildPages(tl.words, cfg.maxWordsPerPage), [tl.words, cfg.maxWordsPerPage]);
  const page = pages.find((p) => t >= p.start && t < p.end);
  if (!page) return null;
  const local = Math.round((t - page.start) * fps);
  const appear = spring({ frame: local, fps, config: { damping: 16, stiffness: 220 } });
  const active = cfg.activeColor ?? tl.style.accent;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 60,
          right: 60,
          top: cfg.y,
          transform: `translateY(-50%) translateY(${(1 - appear) * 30}px) scale(${0.92 + 0.08 * appear})`,
          opacity: appear,
          textAlign: "center",
          fontFamily: fontStack(tl.style.font),
          fontWeight: 800,
          fontSize: cfg.size,
          lineHeight: 1.15,
          color: tl.style.textColor,
          textShadow: "0 4px 18px rgba(0,0,0,0.55), 0 0 2px rgba(0,0,0,0.9)",
        }}
      >
        {page.words.map((w, i) => {
          const isActive = t >= w.start && t < w.end + 0.04;
          const wf = Math.round((t - w.start) * fps);
          // lift instead of a big scale, so an active word never eats the gap to its neighbours
          const lift = isActive ? interpolate(wf, [0, 4, 9], [0, -10, -5], { extrapolateRight: "clamp" }) : 0;
          const pop = isActive ? interpolate(wf, [0, 4, 9], [1, 1.05, 1.03], { extrapolateRight: "clamp" }) : 1;
          const spoken = t >= w.start;
          return (
            <React.Fragment key={i}>
              <span
                style={{
                  display: "inline-block",
                  margin: "0 0.17em",
                  transform: `translateY(${lift}px) scale(${pop})`,
                  color: isActive ? active : tl.style.textColor,
                  opacity: spoken ? 1 : 0.55,
                }}
              >
                {cfg.uppercase ? w.text.toLocaleUpperCase("uz") : w.text}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
