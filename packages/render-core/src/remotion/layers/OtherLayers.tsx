import React, { useMemo } from "react";
import { Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { LayerT } from "@content-factory/schema";
import { EASINGS, mulberry32 } from "../anim";
import { fontStack, useRenderCtx } from "../context";
import { LayerFrame } from "./LayerFrame";

type L<T extends LayerT["type"]> = Extract<LayerT, { type: T }>;

/** Every media path in a timeline lives under public/assets/ of the render job. */
export const assetUrl = (src: string) => staticFile(`assets/${src}`);

export const ShapeLayer: React.FC<{ layer: L<"shape">; durationFrames: number }> = ({ layer, durationFrames }) => {
  const { style } = useRenderCtx();
  const fill = layer.gradient
    ? `linear-gradient(${layer.gradient.angle}deg, ${layer.gradient.from}, ${layer.gradient.to})`
    : (layer.fill ?? (layer.shape === "ring" || layer.shape === "line" ? undefined : style.primary));
  const stroke = layer.stroke ?? style.accent;

  return (
    <LayerFrame layer={layer} durationFrames={durationFrames}>
      {(a) => {
        const progress = a.progress ?? layer.progress;
        if (layer.shape === "rect" || layer.shape === "circle") {
          return (
            <div
              style={{
                width: layer.width,
                height: layer.shape === "circle" ? layer.width : layer.height,
                borderRadius: layer.shape === "circle" ? "50%" : layer.radius,
                background: fill,
                border: layer.strokeWidth > 0 ? `${layer.strokeWidth}px solid ${stroke}` : undefined,
                boxSizing: "border-box",
              }}
            />
          );
        }
        if (layer.shape === "ring") {
          const sw = Math.max(1, layer.strokeWidth || 8);
          const r = layer.width / 2 - sw / 2;
          const c = 2 * Math.PI * r;
          return (
            <svg width={layer.width} height={layer.width} style={{ display: "block", transform: "rotate(-90deg)" }}>
              <circle
                cx={layer.width / 2}
                cy={layer.width / 2}
                r={r}
                fill={layer.fill ?? "none"}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeDasharray={`${c * progress} ${c}`}
              />
            </svg>
          );
        }
        // line: drawn left → right; rotate the layer for other directions
        const sw = Math.max(1, layer.strokeWidth || layer.height || 4);
        return (
          <svg width={layer.width} height={sw} style={{ display: "block", overflow: "visible" }}>
            <line
              x1={sw / 2}
              y1={sw / 2}
              x2={sw / 2 + Math.max(0, layer.width - sw) * progress}
              y2={sw / 2}
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
              opacity={progress > 0.001 ? 1 : 0}
            />
          </svg>
        );
      }}
    </LayerFrame>
  );
};

export const ImageLayer: React.FC<{ layer: L<"image">; durationFrames: number }> = ({ layer, durationFrames }) => {
  const frame = useCurrentFrame();
  const kb = layer.kenBurns
    ? interpolate(frame, [0, durationFrames], [layer.kenBurns.from, layer.kenBurns.to], {
        extrapolateRight: "clamp",
        easing: EASINGS.linear,
      })
    : 1;
  return (
    <LayerFrame layer={layer} durationFrames={durationFrames}>
      {() => (
        <div style={{ width: layer.width, height: layer.height, borderRadius: layer.radius, overflow: "hidden" }}>
          <Img
            src={assetUrl(layer.src)}
            style={{ width: "100%", height: "100%", objectFit: layer.fit, transform: `scale(${kb})` }}
          />
        </div>
      )}
    </LayerFrame>
  );
};

export const VideoLayer: React.FC<{ layer: L<"video">; durationFrames: number }> = ({ layer, durationFrames }) => {
  const { fps } = useVideoConfig();
  return (
    <LayerFrame layer={layer} durationFrames={durationFrames}>
      {() => (
        <div style={{ width: layer.width, height: layer.height, borderRadius: layer.radius, overflow: "hidden" }}>
          <OffthreadVideo
            src={assetUrl(layer.src)}
            trimBefore={Math.round(layer.trimStart * fps)}
            volume={layer.volume}
            muted={layer.muted}
            style={{ width: "100%", height: "100%", objectFit: layer.fit }}
          />
        </div>
      )}
    </LayerFrame>
  );
};

function formatNumber(v: number, decimals: number): string {
  const [int, frac] = v.toFixed(decimals).split(".");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
  return frac ? `${grouped},${frac}` : grouped;
}

export const CounterLayer: React.FC<{ layer: L<"counter">; durationFrames: number }> = ({ layer, durationFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { style } = useRenderCtx();
  const startF = Math.round((layer.enter?.delay ?? 0) * fps);
  const v = interpolate(frame, [startF, startF + Math.round(layer.countDuration * fps)], [layer.from, layer.to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: EASINGS.expoOut,
  });
  return (
    <LayerFrame layer={layer} durationFrames={durationFrames}>
      {() => (
        <div
          style={{
            fontFamily: fontStack(layer.font ?? style.font),
            fontSize: layer.size,
            fontWeight: layer.weight,
            color: layer.color ?? style.textColor,
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
            lineHeight: 1,
          }}
        >
          {layer.prefix}
          {formatNumber(v, layer.decimals)}
          {layer.suffix}
        </div>
      )}
    </LayerFrame>
  );
};

export const ParticlesLayer: React.FC<{ layer: L<"particles">; durationFrames: number }> = ({
  layer,
  durationFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { width, height, style } = useRenderCtx();
  const color = layer.color ?? style.accent;
  const parts = useMemo(() => {
    const r = mulberry32(layer.seed);
    return Array.from({ length: layer.count }, () => ({
      x: r() * width,
      y: r() * height,
      size: layer.minSize + r() * (layer.maxSize - layer.minSize),
      speed: 0.4 + r() * 1.2,
      sway: 10 + r() * 40,
      phase: r() * Math.PI * 2,
    }));
  }, [layer.seed, layer.count, layer.minSize, layer.maxSize, width, height]);
  const t = frame / fps;
  // particles fill the whole frame; ignore x/y offsets of the layer frame
  const full = { ...layer, x: width / 2, y: height / 2 };
  return (
    <LayerFrame layer={full} durationFrames={durationFrames}>
      {() => (
        <svg width={width} height={height} style={{ display: "block" }}>
          {parts.map((p, i) => {
            const span = height + 80;
            const y = (((p.y - t * layer.speed * p.speed) % span) + span) % span - 40;
            const x = p.x + Math.sin(t * 0.8 + p.phase) * p.sway;
            const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + p.phase * 3));
            return <circle key={i} cx={x} cy={y} r={p.size / 2} fill={color} opacity={tw} />;
          })}
        </svg>
      )}
    </LayerFrame>
  );
};
