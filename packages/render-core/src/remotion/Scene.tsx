import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import type { BackgroundT, LayerT, ResolvedScene } from "@content-factory/schema";
import { TextLayer } from "./layers/TextLayer";
import { CounterLayer, ImageLayer, ParticlesLayer, ShapeLayer, VideoLayer } from "./layers/OtherLayers";

const Background: React.FC<{ bg: BackgroundT; durationFrames: number }> = ({ bg, durationFrames }) => {
  const frame = useCurrentFrame();
  const p = durationFrames > 1 ? frame / (durationFrames - 1) : 0;
  const drift = bg.drift ? Math.sin(p * Math.PI) * 18 : 0;
  const stops = bg.colors.length === 1 ? [bg.colors[0], bg.colors[0]] : bg.colors;
  let background: string;
  if (bg.type === "solid") background = bg.colors[0]!;
  else if (bg.type === "radial")
    background = `radial-gradient(circle at 50% ${40 + drift}%, ${stops.join(", ")})`;
  else background = `linear-gradient(${bg.angle + drift}deg, ${stops.join(", ")})`;
  return <AbsoluteFill style={{ background }} />;
};

function renderLayer(layer: LayerT, durationFrames: number) {
  switch (layer.type) {
    case "text":
      return <TextLayer layer={layer} durationFrames={durationFrames} />;
    case "shape":
      return <ShapeLayer layer={layer} durationFrames={durationFrames} />;
    case "image":
      return <ImageLayer layer={layer} durationFrames={durationFrames} />;
    case "video":
      return <VideoLayer layer={layer} durationFrames={durationFrames} />;
    case "counter":
      return <CounterLayer layer={layer} durationFrames={durationFrames} />;
    case "particles":
      return <ParticlesLayer layer={layer} durationFrames={durationFrames} />;
  }
}

export const SceneView: React.FC<{ scene: ResolvedScene; fallbackBg: BackgroundT }> = ({ scene, fallbackBg }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Background bg={scene.background ?? fallbackBg} durationFrames={scene.durationInFrames} />
      {scene.layers.map((layer) => {
        const from = Math.round(layer.start * fps);
        if (from >= scene.durationInFrames) return null;
        const dur =
          layer.duration !== undefined
            ? Math.max(1, Math.min(Math.round(layer.duration * fps), scene.durationInFrames - from))
            : scene.durationInFrames - from;
        return (
          <Sequence key={layer.id} from={from} durationInFrames={dur} layout="none" name={layer.id}>
            {renderLayer(layer, dur)}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
