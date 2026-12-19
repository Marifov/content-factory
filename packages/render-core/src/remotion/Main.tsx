import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import type { BackgroundT, ResolvedTimeline, TransitionT } from "@content-factory/schema";
import { Ctx } from "./context";
import { SceneView } from "./Scene";
import { Captions } from "./Captions";
import { duckedGain, EASINGS } from "./anim";
import { loadFonts } from "./fonts";

loadFonts();

// ── custom "zoom" presentation: outgoing scene pushes in & fades, incoming settles from 115% ──
const ZoomComp: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({
  children,
  presentationDirection,
  presentationProgress,
}) => {
  const p = EASINGS.easeInOut(presentationProgress);
  const style: React.CSSProperties =
    presentationDirection === "entering"
      ? { transform: `scale(${1.15 - 0.15 * p})`, opacity: p }
      : { transform: `scale(${1 + 0.25 * p})`, opacity: 1 - p, filter: `blur(${(p * 8).toFixed(1)}px)` };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};
const zoom = (): TransitionPresentation<Record<string, never>> => ({ component: ZoomComp, props: {} });

const DIR = { left: "from-right", right: "from-left", up: "from-bottom", down: "from-top" } as const;

function presentation(t: TransitionT): TransitionPresentation<any> {
  switch (t.type) {
    case "slide":
      return slide({ direction: DIR[t.direction] });
    case "wipe":
      return wipe({ direction: DIR[t.direction] });
    case "zoom":
      return zoom();
    default:
      return fade();
  }
}

const DEFAULT_BG: BackgroundT = { type: "linear", colors: ["#0B1020", "#1A2550"], angle: 160, drift: true };

const Grain: React.FC<{ amount: number }> = ({ amount }) => {
  const frame = useCurrentFrame();
  if (amount <= 0) return null;
  return (
    <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: amount, pointerEvents: "none" }}>
      <svg width="100%" height="100%">
        <filter id="cf-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={frame % 97} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#cf-grain)" />
      </svg>
    </AbsoluteFill>
  );
};

const MusicBed: React.FC<{ tl: ResolvedTimeline }> = ({ tl }) => {
  const { fps } = useVideoConfig();
  if (!tl.musicAsset) return null;
  const { volume, duckTo } = tl.music;
  return (
    <Audio
      src={staticFile(tl.musicAsset)}
      volume={(f) => duckedGain(f / fps, tl.speechWindows, volume, duckTo)}
    />
  );
};

export const Main: React.FC<{ tl: ResolvedTimeline }> = ({ tl }) => {
  const { fps } = useVideoConfig();
  const look = tl.style.look;
  return (
    <Ctx.Provider value={{ width: tl.width, height: tl.height, style: tl.style }}>
      <AbsoluteFill style={{ backgroundColor: "#000" }}>
        <AbsoluteFill
          style={{ filter: `contrast(${look.contrast}) saturate(${look.saturation}) brightness(${look.brightness})` }}
        >
          <TransitionSeries>
            {tl.scenes.map((scene, i) => {
              const items: React.ReactNode[] = [];
              if (i > 0 && scene.transition && scene.transition.type !== "none" && scene.transitionFrames > 0) {
                items.push(
                  <TransitionSeries.Transition
                    key={`t-${scene.id}`}
                    presentation={presentation(scene.transition)}
                    timing={linearTiming({ durationInFrames: scene.transitionFrames })}
                  />,
                );
              }
              items.push(
                <TransitionSeries.Sequence key={scene.id} durationInFrames={scene.durationInFrames} name={scene.id}>
                  <SceneView scene={scene} fallbackBg={DEFAULT_BG} />
                </TransitionSeries.Sequence>,
              );
              return items;
            })}
          </TransitionSeries>
          {tl.captions.enabled ? <Captions tl={tl} /> : null}
        </AbsoluteFill>

        {look.vignette > 0 ? (
          <AbsoluteFill
            style={{
              background: `radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,${look.vignette}) 100%)`,
              pointerEvents: "none",
            }}
          />
        ) : null}
        <Grain amount={look.grain} />

        {/* ── audio ── */}
        <MusicBed tl={tl} />
        {tl.scenes.map((s) =>
          s.voiceAsset && s.voiceStart !== undefined ? (
            <Sequence key={`v-${s.id}`} from={Math.round(s.voiceStart * fps)} name={`voice-${s.id}`}>
              <Audio src={staticFile(s.voiceAsset)} volume={tl.voice.volume} />
            </Sequence>
          ) : null,
        )}
        {tl.sfxAssets.map((x, i) => (
          <Sequence key={`sfx-${i}`} from={Math.round(x.at * fps)} name={`sfx-${x.kind}`}>
            <Audio src={staticFile(x.asset)} volume={0.55} />
          </Sequence>
        ))}
      </AbsoluteFill>
    </Ctx.Provider>
  );
};
