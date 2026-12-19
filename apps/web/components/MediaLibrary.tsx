"use client";
import Link from "next/link";
import { useState } from "react";
import type { Asset } from "@content-factory/store";
import { ActionButton, api } from "./ui";

export function MediaLibrary({ assets, brands, projects, filter }: {
  assets: Asset[]; brands: { id: string; name: string }[]; projects: { id: string; title: string }[];
  filter: { project?: string; brand?: string; kind?: string };
}) {
  const [files, setFiles] = useState<FileList | null>(null);
  const [brandId, setBrandId] = useState(filter.brand ?? "");
  const [projectId, setProjectId] = useState(filter.project ?? "");
  const q = (k: string, v?: string) => {
    const p = new URLSearchParams(Object.entries({ ...filter, [k]: v }).filter(([, x]) => x) as [string, string][]);
    return `/media${p.toString() ? `?${p}` : ""}`;
  };
  return (
    <div className="stack">
      <div className="card">
        <h2>Yuklash</h2>
        <div className="grid g3">
          <input type="file" multiple accept="video/*,image/*,audio/*" onChange={(e) => setFiles(e.target.files)} />
          <select value={brandId} onChange={(e) => setBrandId(e.target.value)}><option value="">— brend —</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}><option value="">— loyiha —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
        </div>
        <div style={{ marginTop: 10 }}>
          <ActionButton className="btn primary" disabled={!files?.length} action={async () => {
            const fd = new FormData();
            for (const f of Array.from(files!)) fd.append("file", f);
            if (brandId) fd.set("brandId", brandId);
            if (projectId) fd.set("projectId", projectId);
            await api("/api/assets", { method: "POST", body: fd });
          }}>Yuklash</ActionButton>
        </div>
      </div>

      <div className="row">
        {[["", "Hammasi"], ["video", "Video"], ["image", "Rasm"], ["audio", "Audio"]].map(([k, l]) => (
          <Link key={k} className={`badge ${(filter.kind ?? "") === k ? "info" : ""}`} href={q("kind", k || undefined)}>{l}</Link>
        ))}
        {filter.project ? <Link className="badge warn" href={q("project", undefined)}>loyiha filtri ✕</Link> : null}
        {filter.brand ? <Link className="badge warn" href={q("brand", undefined)}>brend filtri ✕</Link> : null}
      </div>

      {assets.length === 0 ? <div className="empty">Fayl yo‘q</div> : (
        <div className="thumbs">
          {assets.map((a) => (
            <div key={a.id} className="thumb">
              <div className="media">
                {a.kind === "video" ? <video src={`/assets/${a.path}`} controls muted preload="metadata" /> :
                  a.kind === "image" ? <img src={`/assets/${a.path}`} alt={a.name} loading="lazy" /> :
                  a.kind === "audio" ? <audio src={`/assets/${a.path}`} controls preload="none" style={{ width: "92%" }} /> : <span className="muted">fayl</span>}
              </div>
              <div className="meta stack" style={{ display: "block" }}>
                <div style={{ fontWeight: 700, wordBreak: "break-all" }}>{a.name}</div>
                <div className="muted">{a.kind} · {(a.size / 1e6).toFixed(1)} MB{a.durationSec ? ` · ${a.durationSec.toFixed(1)}s` : ""}</div>
                <div className="row" style={{ gap: 4, marginTop: 4 }}>
                  <span className="badge">{a.source}</span>
                  {a.brandId ? <span className="badge info">{brands.find((b) => b.id === a.brandId)?.name ?? a.brandId}</span> : null}
                </div>
                <div className="small muted" title="Timeline src">{a.path}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <a className="btn sm" href={`/assets/${a.path}`} download={a.name}>⬇</a>
                  <ActionButton className="btn sm danger" confirm={`"${a.name}" o‘chirilsinmi? Fayl diskdan ham o‘chadi.`} action={() => api(`/api/assets/${a.id}`, { method: "DELETE" })}>O‘chirish</ActionButton>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
