import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { LayerT } from "@content-factory/schema";
import { layerMotion, sampleTrack } from "../anim";
import { useRenderCtx } from "../context";

const ANCHOR: Record<LayerT["anchor"], string> = {
  center: "translate(-50%, -50%)",
  top: "translate(-50%, 0)",
  bottom: "translate(-50%, -100%)",
  left: "translate(0, -50%)",
  right: "translate(-100%, -50%)",
  topLeft: "translate(0, 0)",
};

export interface Animated {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
  blur: number;
  glow: number;
  progress: number | undefined;
}

/** Evaluates the base values, keyframe tracks and enter/exit motion of a layer for the current frame. */
export function useAnimated(layer: LayerT, durationFrames: number): { a: Animated; maskOffset: number } {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { width, height } = useRenderCtx();
  const t = frame / fps;

  const a: Animated = {
    x: layer.x ?? width / 2,
    y: layer.y ?? height / 2,
    scale: layer.scale,
    rotate: layer.rotate,
    opacity: layer.opacity,
    blur: 0,
    glow: layer.glow?.radius ?? 0,
    progress: "progress" in layer ? (layer.progress as number) : undefined,
  };
  for (const tr of layer.tracks) {
    const v = sampleTrack(tr, t);
    if (tr.prop === "progress") a.progress = Math.min(1, Math.max(0, v));
    else (a as unknown as Record<string, number>)[tr.prop] = v;
  }

  const m = layerMotion(layer.enter, layer.exit, frame, durationFrames, fps);
  a.x += m.dx;
  a.y += m.dy;
  a.scale *= m.scale;
  a.opacity *= m.opacity;
  a.blur += m.blur;
  return { a, maskOffset: m.maskOffset };
}

export const LayerFrame: React.FC<{
  layer: LayerT;
  durationFrames: number;
  children: (a: Animated) => React.ReactNode;
}> = ({ layer, durationFrames, children }) => {
  const { a, maskOffset } = useAnimated(layer, durationFrames);
  const filters: string[] = [];
  if (a.blur > 0.05) filters.push(`blur(${a.blur.toFixed(2)}px)`);
  if (layer.glow && a.glow > 0.5) {
    filters.push(`drop-shadow(0 0 ${a.glow.toFixed(1)}px ${layer.glow.color})`);
  }
  const inner = (
    <div
      style={{
        transform: maskOffset > 0 ? `translateY(${(maskOffset * 110).toFixed(2)}%)` : undefined,
      }}
    >
      {children(a)}
    </div>
  );
  return (
    <div
      style={{
        position: "absolute",
        left: a.x,
        top: a.y,
        transform: `${ANCHOR[layer.anchor]} rotate(${a.rotate}deg) scale(${a.scale})`,
        transformOrigin: "center center",
        opacity: Math.max(0, Math.min(1, a.opacity)),
        filter: filters.length ? filters.join(" ") : undefined,
        overflow: layer.enter?.type === "maskUp" || layer.exit?.type === "maskUp" ? "hidden" : undefined,
        willChange: "transform",
      }}
    >
      {inner}
    </div>
  );
};
