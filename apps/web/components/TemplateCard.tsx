"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton, api } from "./ui";
import { ClientPreview } from "./ClientPreview";

export function TemplateCard({ t, brands }: {
  t: { id: string; name: string; description: string; format: string; builtIn: boolean; scenes: number; timeline: unknown };
  brands: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [title, setTitle] = useState("");
  const [brandId, setBrandId] = useState("");
  return (
    <div className="card stack">
      <div className="row between"><h2 style={{ margin: 0 }}>{t.name}</h2>{t.builtIn ? <span className="badge info">ichki</span> : null}</div>
      <div className="small muted">{t.format} · {t.scenes} sahna</div>
      <p className="small" style={{ margin: 0 }}>{t.description}</p>
      {show ? <ClientPreview timeline={t.timeline} maxHeight={420} /> : <button className="btn sm" onClick={() => setShow(true)}>Preview</button>}
      <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Yangi loyiha nomi" />
      <select value={brandId} onChange={(e) => setBrandId(e.target.value)}><option value="">— brend —</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      <div className="row">
        <ActionButton className="btn primary" refresh={false} action={() => api<{ id: string }>(`/api/templates/${t.id}/use`, { method: "POST", json: { title, brandId } })} onDone={(p) => router.push(`/projects/${(p as any).id}`)}>Loyiha yaratish</ActionButton>
        {!t.builtIn ? <ActionButton className="btn danger" confirm="Shablon o‘chirilsinmi?" action={() => api(`/api/templates/${t.id}`, { method: "DELETE" })}>O‘chirish</ActionButton> : null}
      </div>
    </div>
  );
}
