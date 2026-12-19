"use client";
/**
 * Live preview: the SAME React composition the renderer uses, played in the
 * browser with @remotion/player. Voice timing is estimated (no audio here);
 * the final render measures the real narrator.
 */
import { Player, type PlayerRef } from "@remotion/player";
import { forwardRef, useMemo } from "react";
import { Main } from "@content-factory/render-core/src/remotion/Main";
import { previewResolve } from "@content-factory/render-core/src/remotion/preview";

export const Preview = forwardRef<PlayerRef, { timeline: unknown; maxHeight?: number; onError?: (m: string | null) => void }>(
  function Preview({ timeline, maxHeight = 640 }, ref) {
    const res = useMemo(() => {
      try {
        return { tl: previewResolve(timeline), err: null as string | null };
      } catch (e) {
        return { tl: null, err: (e as Error).message };
      }
    }, [timeline]);
    if (!res.tl) return <div className="notice err" style={{ whiteSpace: "pre-wrap" }}>{res.err}</div>;
    const { tl } = res;
    const w = Math.min(maxHeight * (tl.width / tl.height), 560);
    return (
      <div>
        <Player
          ref={ref}
          component={Main as any}
          inputProps={{ tl }}
          durationInFrames={tl.durationInFrames}
          fps={tl.meta.fps}
          compositionWidth={tl.width}
          compositionHeight={tl.height}
          controls
          loop
          style={{ width: w, maxWidth: "100%", aspectRatio: `${tl.width} / ${tl.height}`, borderRadius: 12, overflow: "hidden", background: "#000" }}
          acknowledgeRemotionLicense
          numberOfSharedAudioTags={0}
        />
        <div className="small muted" style={{ marginTop: 6 }}>
          Preview: ovoz va musiqasiz, diktor vaqti taxminiy ({(tl.durationInFrames / tl.meta.fps).toFixed(1)}s). Yakuniy render aniq o‘lchaydi.
        </div>
      </div>
    );
  },
);
