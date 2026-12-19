import { createContext, useContext } from "react";
import type { StyleT } from "@content-factory/schema";

export interface RenderCtx {
  width: number;
  height: number;
  style: StyleT;
}

export const Ctx = createContext<RenderCtx | null>(null);

export function useRenderCtx(): RenderCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("RenderCtx missing");
  return c;
}

export function fontStack(name: string): string {
  return `"${name}", "Inter Display", sans-serif`;
}
