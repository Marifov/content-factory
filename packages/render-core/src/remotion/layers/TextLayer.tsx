import React from "react";
import { spring, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { LayerT } from "@content-factory/schema";
import { EASINGS, presetState } from "../anim";
import { fontStack, useRenderCtx } from "../context";
import { LayerFrame } from "./LayerFrame";

type TextL = Extract<LayerT, { type: "text" }>;

interface Unit {
  text: string;
  wordIndex: number;
  /** true → a breaking space follows this unit */
  spaceAfter: boolean;
  lineBreakAfter: boolean;
}

function splitUnits(text: string, mode: "words" | "chars" | "lines" | "none"): Unit[] {
  const lines = text.split("\n");
  const out: Unit[] = [];
  let w = 0;
  lines.forEach((line, li) => {
    const words = line.split(/\s+/).filter(Boolean);
    const lastLine = li === lines.length - 1;
    if (mode === "lines") {
      out.push({ text: line, wordIndex: w, spaceAfter: false, lineBreakAfter: !lastLine });
      w += words.length;
      return;
    }
    words.forEach((word, wi) => {
      const lastWord = wi === words.length - 1;
      if (mode === "chars") {
        [...word].forEach((ch, ci) => {
          const lastChar = ci === word.length - 1;
          out.push({
            text: ch,
            wordIndex: w,
            spaceAfter: lastChar && !lastWord,
            lineBreakAfter: lastChar && lastWord && !lastLine,
          });
        });
      } else {
        out.push({ text: word, wordIndex: w, spaceAfter: !lastWord, lineBreakAfter: lastWord && !lastLine });
      }
      w++;
    });
  });
  return out;
}

const KineticUnit: React.FC<{
  unit: Unit;
  index: number;
  layer: TextL;
  color: string;
}> = ({ unit, index, layer, color }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = layer.kinetic!;
  const delay = Math.round(((layer.enter?.delay ?? 0) + index * k.stagger) * fps);
  const dur = Math.max(1, Math.round(k.duration * fps));
  const f = frame - delay;
  let p: number;
  if (f <= 0) p = 0;
  else if (k.spring) p = spring({ frame: f, fps, config: k.spring, durationInFrames: dur });
  else
    p = interpolate(f, [0, dur], [0, 1], {
      extrapolateRight: "clamp",
      easing: k.preset === "pop" ? EASINGS.backOut : EASINGS.expoOut,
    });
  const distance = layer.size * 0.9;
  const s = presetState(k.preset, p, distance);
  const masked = k.preset === "maskUp";
  const span = (
    <span
      style={{
        display: "inline-block",
        whiteSpace: "pre",
        color,
        transform: `translate(${s.dx.toFixed(2)}px, ${(s.dy + (masked ? s.maskOffset * layer.size * 1.2 : 0)).toFixed(2)}px) scale(${s.scale.toFixed(4)})`,
        opacity: masked ? 1 : s.opacity,
        filter: s.blur > 0.05 ? `blur(${s.blur.toFixed(2)}px)` : undefined,
      }}
    >
      {unit.text}
    </span>
  );
  return masked ? (
    <span style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.08em" }}>
      {span}
    </span>
  ) : (
    span
  );
};

export const TextLayer: React.FC<{ layer: TextL; durationFrames: number }> = ({ layer, durationFrames }) => {
  const { style } = useRenderCtx();
  const base = layer.color ?? style.textColor;
  const hl = layer.highlightColor ?? style.accent;
  const text = layer.uppercase ? layer.text.toLocaleUpperCase("uz") : layer.text;
  const units = splitUnits(text, layer.kinetic ? layer.kinetic.mode : "words");
  const hlSet = new Set(layer.highlightWords);

  return (
    <LayerFrame layer={layer} durationFrames={durationFrames}>
      {() => (
        <div
          style={{
            width: layer.maxWidth,
            textAlign: layer.align,
            fontFamily: fontStack(layer.font ?? style.font),
            fontSize: layer.size,
            fontWeight: layer.weight,
            lineHeight: layer.lineHeight,
            letterSpacing: `${layer.letterSpacing}em`,
          }}
        >
          <span
            style={{
              display: "inline",
              background: layer.background?.color,
              padding: layer.background ? `${layer.background.padY}px ${layer.background.padX}px` : undefined,
              borderRadius: layer.background?.radius,
              boxDecorationBreak: "clone",
              WebkitBoxDecorationBreak: "clone",
            }}
          >
            {units.map((u, i) => {
              const color = hlSet.has(u.wordIndex) ? hl : base;
              const node = layer.kinetic ? (
                <KineticUnit key={i} unit={u} index={i} layer={layer} color={color} />
              ) : (
                <span key={i} style={{ color }}>
                  {u.text}
                </span>
              );
              return (
                <React.Fragment key={i}>
                  {node}
                  {u.spaceAfter ? " " : null}
                  {u.lineBreakAfter ? <br /> : null}
                </React.Fragment>
              );
            })}
          </span>
        </div>
      )}
    </LayerFrame>
  );
};
