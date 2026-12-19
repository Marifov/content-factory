"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "./ui";

export function NewProjectForm({ brands, open: initialOpen }: { brands: { id: string; name: string }[]; open?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(!!initialOpen);
  const [f, setF] = useState({ title: "", brandId: "", format: "9:16", mode: "STANDARD", category: "general", targetSeconds: 30, brief: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  if (!open) return <button className="btn primary" onClick={() => setOpen(true)}>+ Yangi loyiha</button>;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2>Yangi loyiha</h2>
      <div className="grid g3">
        <div className="field"><label>Sarlavha</label><input className="input" value={f.title} onChange={set("title")} placeholder="Masalan: Qishki aksiya e'loni" /></div>
        <div className="field"><label>Brend</label>
          <select value={f.brandId} onChange={set("brandId")}>
            <option value="">— brendsiz —</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="field"><label>Kategoriya</label>
          <select value={f.category} onChange={set("category")}>
            <option value="general">Umumiy</option><option value="ads">Reklama</option><option value="education">Ta'lim</option>
            <option value="news">Yangilik (tasdiq talab)</option><option value="medical">Tibbiy (tasdiq talab)</option>
          </select>
        </div>
        <div className="field"><label>Format</label>
          <select value={f.format} onChange={set("format")}><option>9:16</option><option>1:1</option><option>16:9</option></select>
        </div>
        <div className="field"><label>Montaj rejimi</label>
          <select value={f.mode} onChange={set("mode")}><option>STANDARD</option><option>PRO</option><option>CINEMA</option></select>
        </div>
        <div className="field"><label>Davomiylik (s)</label><input className="input" type="number" min={5} max={300} value={f.targetSeconds} onChange={set("targetSeconds")} /></div>
      </div>
      <div className="field" style={{ marginTop: 12 }}>
        <label>Brif — nima haqida, kimga, qanday his-tuyg‘u, CTA</label>
        <textarea value={f.brief} onChange={set("brief")} rows={4} placeholder="Auditoriya, asosiy xabar, faktlar (faqat tasdiqlangan), kerakli uslub…" />
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              const p = await api<{ id: string }>("/api/projects", { method: "POST", json: { ...f, targetSeconds: Number(f.targetSeconds) } });
              router.push(`/projects/${p.id}`);
            } catch (e) {
              setErr((e as Error).message);
              setBusy(false);
            }
          }}
        >
          Yaratish
        </button>
        <button className="btn" onClick={() => setOpen(false)}>Bekor</button>
        {err ? <span className="err small">{err}</span> : null}
      </div>
    </div>
  );
}
