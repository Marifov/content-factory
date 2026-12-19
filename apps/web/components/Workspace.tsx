"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Asset, Brand, Job, Project, Revision } from "@content-factory/store";
import { ActionButton, api, NotConfigured } from "./ui";
import { ClientPreview } from "./ClientPreview";
import { JobList } from "./JobList";
import { RenderResult } from "./RenderResult";

type Providers = { ai: boolean; claude: boolean; gemini: boolean; telegram: boolean };
const TABS = ["Brif va AI", "Montaj", "Render", "Tasdiq va e‘lon", "Tarix"] as const;

export function Workspace(props: {
  project: Project; brand: Brand | null; brands: { id: string; name: string }[];
  jobs: Job[]; revisions: Revision[]; assets: Asset[]; providers: Providers;
}) {
  const { project: p, jobs, providers } = props;
  const [tab, setTab] = useState<(typeof TABS)[number]>(p.timeline ? "Montaj" : "Brif va AI");
  return (
    <div className="split">
      <div>
        <div className="tabs">
          {TABS.map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        {tab === "Brif va AI" ? <BriefTab {...props} /> : null}
        {tab === "Montaj" ? <TimelineTab project={p} providers={providers} /> : null}
        {tab === "Render" ? <RenderTab project={p} jobs={jobs} /> : null}
        {tab === "Tasdiq va e‘lon" ? <ApprovalTab project={p} providers={providers} /> : null}
        {tab === "Tarix" ? <HistoryTab project={p} revisions={props.revisions} /> : null}
      </div>
      <div className="stack">
        <div className="card">
          <h2>Preview</h2>
          {p.timeline ? <ClientPreview timeline={p.timeline} maxHeight={560} /> : <div className="empty">Timeline hali yo‘q</div>}
        </div>
        <div className="card">
          <h2>Joblar</h2>
          <JobList jobs={jobs} limit={6} />
        </div>
      </div>
    </div>
  );
}

function BriefTab({ project: p, brands, assets, providers }: Parameters<typeof Workspace>[0]) {
  const router = useRouter();
  const [f, setF] = useState({ title: p.title, brief: p.brief, mode: p.mode, format: p.format, category: p.category, brandId: p.brandId ?? "", targetSeconds: p.targetSeconds });
  const [autoRender, setAutoRender] = useState(true);
  const [refId, setRefId] = useState(p.referenceAssetId ?? "");
  const videos = assets.filter((a) => a.kind === "video");
  return (
    <div className="stack">
      <div className="card">
        <h2>Brif</h2>
        <div className="grid g3">
          <div className="field"><label>Sarlavha</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div className="field"><label>Brend</label>
            <select value={f.brandId} onChange={(e) => setF({ ...f, brandId: e.target.value })}>
              <option value="">— brendsiz —</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></div>
          <div className="field"><label>Kategoriya</label>
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as any })}>
              <option value="general">Umumiy</option><option value="ads">Reklama</option><option value="education">Ta'lim</option>
              <option value="news">Yangilik (tasdiq)</option><option value="medical">Tibbiy (tasdiq)</option>
            </select></div>
          <div className="field"><label>Rejim</label>
            <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as any })}><option>STANDARD</option><option>PRO</option><option>CINEMA</option></select></div>
          <div className="field"><label>Format</label>
            <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value as any })}><option>9:16</option><option>1:1</option><option>16:9</option></select></div>
          <div className="field"><label>Davomiylik (s)</label><input className="input" type="number" value={f.targetSeconds} onChange={(e) => setF({ ...f, targetSeconds: Number(e.target.value) })} /></div>
        </div>
        <div className="field" style={{ marginTop: 12 }}><label>Brif</label><textarea rows={5} value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} /></div>
        <div className="row" style={{ marginTop: 12 }}>
          <ActionButton action={() => api(`/api/projects/${p.id}`, { method: "PATCH", json: f })}>Saqlash</ActionButton>
        </div>
      </div>

      <div className="card">
        <h2>AI bilan yaratish</h2>
        <p className="muted small" style={{ marginTop: 0 }}>ChatGPT ssenariy yozadi → Claude montaj rejasini Timeline JSON qilib tuzadi (sxemadan o‘tmasa avtomatik tuzatiladi) → render.</p>
        {!providers.ai ? <NotConfigured what="AI generatsiya" vars={["OPENAI_API_KEY", "ANTHROPIC_API_KEY"]} /> : (
          <div className="row">
            <label className="row" style={{ margin: 0, color: "var(--text)" }}><input type="checkbox" checked={autoRender} onChange={(e) => setAutoRender(e.target.checked)} /> tayyor bo‘lgach render qilish</label>
            <ActionButton className="btn primary" disabled={!p.brief.trim() ? "Avval brifni saqlang" : false}
              action={() => api(`/api/projects/${p.id}/generate`, { method: "POST", json: { render: autoRender } })}>
              Ssenariy + montaj yaratish
            </ActionButton>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Reference Intelligence</h2>
        <p className="muted small" style={{ marginTop: 0 }}>
          Referens video: montaj ritmi, kesishlar, ranglar, ovoz balandligi lokal o‘lchanadi{providers.gemini ? "; Gemini kompozitsiya, tipografiya, kamera va o‘tishlarni tahlil qiladi." : ". Gemini kaliti bo‘lsa — semantik tahlil ham."}
        </p>
        {videos.length === 0 ? (
          <div className="small muted">Avval <a href={`/media?project=${p.id}`}><u>Media Library</u></a> ga referens video yuklang (shu loyihaga bog‘lab).</div>
        ) : (
          <div className="row">
            <select value={refId} onChange={(e) => setRefId(e.target.value)} style={{ maxWidth: 360 }}>
              <option value="">— video tanlang —</option>{videos.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <ActionButton disabled={!refId} action={() => api(`/api/projects/${p.id}/reference`, { method: "POST", json: { assetId: refId } })}>Tahlil qilish</ActionButton>
          </div>
        )}
        {p.referenceAnalysis ? (
          <div style={{ marginTop: 12 }}>
            <div className="grid g4">
              <div><div className="small muted">Kesishlar</div><b>{p.referenceAnalysis.measured.cuts.length}</b></div>
              <div><div className="small muted">O‘rtacha kadr</div><b>{p.referenceAnalysis.measured.avgShotSec.toFixed(2)}s</b></div>
              <div><div className="small muted">Kesish/daqiqa</div><b>{p.referenceAnalysis.measured.shotsPerMinute.toFixed(0)}</b></div>
              <div><div className="small muted">Loudness</div><b>{p.referenceAnalysis.measured.loudnessLUFS?.toFixed(1) ?? "—"} LUFS</b></div>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              {p.referenceAnalysis.measured.dominantColors.map((c, i) => <span key={i} title={c} style={{ width: 34, height: 22, borderRadius: 6, background: c, border: "1px solid var(--line)" }} />)}
            </div>
            {p.referenceAnalysis.semantic ? <pre style={{ whiteSpace: "pre-wrap", maxHeight: 260, overflow: "auto" }}>{JSON.stringify(p.referenceAnalysis.semantic, null, 2)}</pre> : null}
            {p.referenceAnalysis.semanticError ? <div className="small muted" style={{ marginTop: 6 }}>{p.referenceAnalysis.semanticError}</div> : null}
          </div>
        ) : null}
      </div>

      {p.script ? (
        <div className="card">
          <div className="row between"><h2>Ssenariy</h2><span className="small muted">{p.script.source}</span></div>
          <p><b>Hook:</b> {p.script.hook}</p>
          <p className="muted">{p.script.concept}</p>
          <table>
            <thead><tr><th>Sahna</th><th>Diktor</th><th>Vizual</th></tr></thead>
            <tbody>{p.script.scenes.map((s) => <tr key={s.id}><td><code>{s.id}</code><div className="small muted">{s.onScreenText}</div></td><td>{s.voice}</td><td className="small muted">{s.visual}</td></tr>)}</tbody>
          </table>
          {p.script.cta ? <p><b>CTA:</b> {p.script.cta}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function TimelineTab({ project: p, providers }: { project: Project; providers: Providers }) {
  const initial = useMemo(() => (p.timeline ? JSON.stringify(p.timeline, null, 2) : ""), [p.timeline]);
  const [text, setText] = useState(initial);
  const [instruction, setInstruction] = useState("");
  const parsed = useMemo(() => { try { return { v: JSON.parse(text), e: null }; } catch (e) { return { v: null, e: (e as Error).message }; } }, [text]);
  return (
    <div className="stack">
      {providers.ai && p.timeline ? (
        <div className="card">
          <h2>AI orqali tahrir</h2>
          <div className="row">
            <input className="input" style={{ flex: 1, minWidth: 220 }} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Masalan: 2-sahnadagi sarlavhani kattaroq qil va sariq rangga bo‘ya" />
            <ActionButton className="btn primary" disabled={!instruction.trim()} action={async () => { await api(`/api/projects/${p.id}/edit`, { method: "POST", json: { instruction } }); setInstruction(""); }}>Bajarish</ActionButton>
          </div>
          <div className="small muted" style={{ marginTop: 6 }}>Natija validatsiyadan o‘tadi va yangi revision bo‘lib saqlanadi.</div>
        </div>
      ) : null}
      <div className="card">
        <div className="row between">
          <h2>Timeline JSON</h2>
          <span className="small muted">format: docs/timeline-format.md</span>
        </div>
        {!p.timeline ? <p className="muted small">Timeline yo‘q: AI bilan yarating, shablondan boshlang yoki bu yerga JSON yozing.</p> : null}
        <textarea className="mono" rows={24} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        {parsed.e && text ? <div className="err small">JSON xato: {parsed.e}</div> : null}
        <div className="row" style={{ marginTop: 10 }}>
          <ActionButton className="btn primary" disabled={!text || !!parsed.e} action={() => api(`/api/projects/${p.id}`, { method: "PATCH", json: { timeline: parsed.v, note: "JSON tahrir" } })}>Validatsiya + saqlash</ActionButton>
          <button className="btn" onClick={() => setText(initial)} disabled={text === initial}>Qaytarish</button>
        </div>
      </div>
    </div>
  );
}

function RenderTab({ project: p, jobs }: { project: Project; jobs: Job[] }) {
  const renders = jobs.filter((j) => j.type === "render");
  const scenes: string[] = (p.timeline as any)?.scenes?.map((s: any) => s.id) ?? [];
  const [scene, setScene] = useState("");
  return (
    <div className="stack">
      <div className="card">
        <h2>Render</h2>
        <p className="muted small" style={{ marginTop: 0 }}>To‘liq render: diktor, subtitr, musiqa, mastering (-14 LUFS) va QC. Sahna bo‘yicha — faqat bitta fragment qayta render qilinadi.</p>
        <div className="row">
          <ActionButton className="btn primary" disabled={!p.timeline ? "Timeline yo‘q" : false} action={() => api(`/api/projects/${p.id}/render`, { method: "POST", json: {} })}>To‘liq render</ActionButton>
          <select value={scene} onChange={(e) => setScene(e.target.value)} style={{ maxWidth: 200 }}>
            <option value="">— sahna —</option>{scenes.map((s) => <option key={s}>{s}</option>)}
          </select>
          <ActionButton disabled={!scene} action={() => api(`/api/projects/${p.id}/render`, { method: "POST", json: { scene } })}>Sahnani render</ActionButton>
        </div>
      </div>
      {renders.filter((j) => j.status === "done").length === 0 ? <div className="empty">Hali tayyor render yo‘q</div> : null}
      {renders.filter((j) => j.status === "done").map((j) => <RenderResult key={j.id} job={j} />)}
    </div>
  );
}

function ApprovalTab({ project: p, providers }: { project: Project; providers: Providers }) {
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");
  const [caption, setCaption] = useState(p.title);
  const blocked = p.approval.required && !p.approval.approved;
  return (
    <div className="stack">
      <div className="card">
        <h2>Inson tasdig‘i</h2>
        {!p.approval.required ? <p className="muted">Bu kategoriya ({p.category}) uchun tasdiq majburiy emas.</p> : (
          <p className="muted" style={{ marginTop: 0 }}>Tibbiy va yangilik kontenti inson tomonidan ko‘rib chiqilib tasdiqlanmaguncha e‘lon qilinmaydi. Timeline o‘zgarsa tasdiq bekor bo‘ladi.</p>
        )}
        {p.approval.approved ? (
          <div className="row">
            <span className="badge ok">Tasdiqlagan: {p.approval.by} · {p.approval.at ? new Date(p.approval.at).toLocaleString("uz-UZ") : ""}</span>
            <ActionButton className="btn sm danger" action={() => api(`/api/projects/${p.id}/approve`, { method: "POST", json: { approved: false } })}>Tasdiqni bekor qilish</ActionButton>
          </div>
        ) : (
          <div className="grid g2">
            <div className="field"><label>Tasdiqlovchi (ism, lavozim)</label><input className="input" value={by} onChange={(e) => setBy(e.target.value)} /></div>
            <div className="field"><label>Izoh</label><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
            <div><ActionButton className="btn accent" disabled={!p.lastRenderJobId ? "Avval render qiling va videoni ko‘ring" : !by.trim()} action={() => api(`/api/projects/${p.id}/approve`, { method: "POST", json: { by, note } })}>Ko‘rib chiqdim — tasdiqlayman</ActionButton></div>
          </div>
        )}
      </div>
      <div className="card">
        <h2>Telegram kanalga e‘lon</h2>
        {!providers.telegram ? <NotConfigured what="Telegram e‘lon" vars={["TELEGRAM_BOT_TOKEN", "TELEGRAM_PUBLISH_CHAT_ID"]} /> : (
          <>
            <div className="field"><label>Izoh (caption)</label><textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} /></div>
            <div className="row" style={{ marginTop: 10 }}>
              <ActionButton className="btn primary" disabled={blocked ? "Tasdiq kerak" : !p.lastRenderJobId ? "Render yo‘q" : false}
                confirm="Video Telegram kanalga yuboriladi. Davom etasizmi?"
                action={() => api(`/api/projects/${p.id}/publish`, { method: "POST", json: { caption } })}>E‘lon qilish</ActionButton>
              {p.publishedAt ? <span className="badge ok">e‘lon qilingan: {new Date(p.publishedAt).toLocaleString("uz-UZ")}</span> : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function HistoryTab({ project: p, revisions }: { project: Project; revisions: Revision[] }) {
  const [name, setName] = useState("");
  return (
    <div className="stack">
      <div className="card">
        <h2>Shablon sifatida saqlash</h2>
        <div className="row">
          <input className="input" style={{ maxWidth: 320 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Shablon nomi" />
          <ActionButton disabled={!p.timeline ? "Timeline yo‘q" : !name.trim()} action={() => api("/api/templates", { method: "POST", json: { projectId: p.id, name } })}>Saqlash</ActionButton>
        </div>
      </div>
      <div className="card">
        <h2>Revisionlar</h2>
        {revisions.length === 0 ? <div className="empty">Tarix bo‘sh</div> : (
          <table><tbody>
            {revisions.map((r) => (
              <tr key={r.id}>
                <td><span className="badge">{r.kind}</span> <span className="badge info">{r.source}</span></td>
                <td>{r.note}</td>
                <td className="small muted">{new Date(r.createdAt).toLocaleString("uz-UZ")}</td>
                <td><ActionButton className="btn sm" confirm="Shu versiyani tiklash?" action={() => api(`/api/projects/${p.id}/revisions`, { method: "POST", json: { revisionId: r.id } })}>Tiklash</ActionButton></td>
              </tr>
            ))}
          </tbody></table>
        )}
      </div>
    </div>
  );
}
