"use client";
import dynamic from "next/dynamic";

export const ClientEditor = dynamic(() => import("./Editor").then((m) => m.Editor), {
  ssr: false,
  loading: () => <div className="empty">Editor yuklanmoqda…</div>,
});
