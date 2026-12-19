"use client";
import dynamic from "next/dynamic";

export const ClientMotion = dynamic(() => import("./MotionStudio").then((m) => m.MotionStudio), {
  ssr: false,
  loading: () => <div className="empty">Motion Studio yuklanmoqda…</div>,
});
