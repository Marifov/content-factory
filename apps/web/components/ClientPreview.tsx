"use client";
import dynamic from "next/dynamic";

/** Player only runs in the browser. */
export const ClientPreview = dynamic(() => import("./Preview").then((m) => m.Preview), {
  ssr: false,
  loading: () => <div className="empty">Preview yuklanmoqda…</div>,
});
