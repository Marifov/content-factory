import React from "react";
import { Composition, registerRoot } from "remotion";
import type { ResolvedTimeline } from "@content-factory/schema";
import { Main } from "./Main";

/**
 * Single generic composition. Everything about the video (size, fps, length,
 * scenes, layers) comes from the validated + resolved timeline passed as
 * input props by the render pipeline. There is no hard-coded template.
 */
const Root: React.FC = () => (
  <Composition
    id="Timeline"
    component={Main as unknown as React.FC<Record<string, unknown>>}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={30}
    defaultProps={{ tl: null }}
    calculateMetadata={({ props }) => {
      const tl = (props as { tl: ResolvedTimeline | null }).tl;
      if (!tl) throw new Error("No timeline passed. Use the `cf render` CLI.");
      return { width: tl.width, height: tl.height, fps: tl.meta.fps, durationInFrames: tl.durationInFrames };
    }}
  />
);

registerRoot(Root);
