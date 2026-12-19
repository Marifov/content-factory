"use client";
import { useState } from "react";
import { ActionButton, api, NotConfigured } from "./ui";

type Opt = { id: string; name: string };

export function Studio(p: {
  projects: { id: string; title: string; hasScript: boolean }[]; brands: Opt[]; images: Opt[];
  veo: boolean; openai: boolean; ai: boolean; veoModel: string;
}) {
  const [mode, setMode] = useState<"veo" | "image" | "flow">("veo");
  return (
    <div className="card">
      <div className="tabs">
        <button className={mode === "veo" ? "on" : ""} onClick={() => setMode("veo")}>Avtomatik video (Veo API)</button>
        <button className={mode === "flow" ? "on" : ""} onClick={() => setMode("flow")}>Flow Assisted</button>
        <button className={mode === "image" ? "on" : ""} onClick={() => setMode("image")}>AI rasm (ChatGPT)</button>
      </div>
      {mode === "veo" ? <Veo {...p} /> : null}
      {mode === "image" ? <ImageGen {...p} /> : null}
      {mode === "flow" ? <Flow {...p} /> : null}
    </div>
  );
}

function Common({ projects, brands, v, set }: { projects: { id: string; title: string }[]; brands: Opt[]; v: any; set: (k: string, x: string) => void }) {
  return (
    <div className="grid g2">
      <div className="field"><label>Loyihaga bog‘lash</label>
        <select value={v.projectId} onChange={(e) => set("projectId", e.target.value)}><option value="">—</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></div>
      <div className="field"><label>Brendga bog‘lash</label>
        <select value={v.brandId} onChange={(e) => set("brandId", e.target.value)}><option value="">—</option>{brands.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
    </div>
  );
}

function Veo(p: Parameters<typeof Studio>[0]) {
  const [v, setV] = useState({ prompt: "", negativePrompt: "", aspectRatio: "9:16", imageAssetId: "", projectId: "", brandId: "" });
  const set = (k: string, x: string) => setV({ ...v, [k]: x });
  if (!p.veo) return <NotConfigured what="Veo avtomatik video" vars={["GEMINI_API_KEY"]} />;
  return (
    <div className="stack">
      <p className="muted small" style={{ margin: 0 }}>Model: <code>{p.veoModel}</code> (VEO_MODEL). Text-to-video yoki boshlang‘ich rasmdan (image-to-video). Generatsiya pullik — har bosish yangi so‘rov.</p>
      <div className="field"><label>Prompt (inglizcha tavsiya etiladi)</label><textarea rows={4} value={v.prompt} onChange={(e) => set("prompt", e.target.value)} placeholder="Slow dolly-in on a modern clinic reception at golden hour, soft light, realistic…" /></div>
      <div className="grid g3">
        <div className="field"><label>Format</label><select value={v.aspectRatio} onChange={(e) => set("aspectRatio", e.target.value)}><option>9:16</option><option>16:9</option></select></div>
        <div className="field"><label>Boshlang‘ich rasm (ixtiyoriy)</label>
          <select value={v.imageAssetId} onChange={(e) => set("imageAssetId", e.target.value)}><option value="">—</option>{p.images.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
        <div className="field"><label>Negativ prompt</label><input className="input" value={v.negativePrompt} onChange={(e) => set("negativePrompt", e.target.value)} placeholder="text, watermark, blur" /></div>
      </div>
      <Common projects={p.projects} brands={p.brands} v={v} set={set} />
      <ActionButton className="btn primary" disabled={!v.prompt.trim()} confirm="Veo generatsiyasi pullik. Davom etasizmi?"
        action={() => api("/api/jobs", { method: "POST", json: { type: "veo", payload: v } })}>Video yaratish</ActionButton>
    </div>
  );
}

function ImageGen(p: Parameters<typeof Studio>[0]) {
  const [v, setV] = useState({ prompt: "", size: "1024x1536", projectId: "", brandId: "" });
  const set = (k: string, x: string) => setV({ ...v, [k]: x });
  if (!p.openai) return <NotConfigured what="AI rasm (OpenAI)" vars={["OPENAI_API_KEY"]} />;
  return (
    <div className="stack">
      <div className="field"><label>Prompt</label><textarea rows={4} value={v.prompt} onChange={(e) => set("prompt", e.target.value)} /></div>
      <div className="field"><label>O‘lcham</label><select value={v.size} onChange={(e) => set("size", e.target.value)}><option>1024x1536</option><option>1024x1024</option><option>1536x1024</option></select></div>
      <Common projects={p.projects} brands={p.brands} v={v} set={set} />
      <ActionButton className="btn primary" disabled={!v.prompt.trim()} action={() => api("/api/jobs", { method: "POST", json: { type: "openai-image", payload: v } })}>Rasm yaratish</ActionButton>
    </div>
  );
}

function Flow(p: Parameters<typeof Studio>[0]) {
  const [projectId, setProjectId] = useState("");
  const [pack, setPack] = useState<{ prompts: { scene: string; prompt: string }[]; source: string } | null>(null);
  const [files, setFiles] = useState<FileList | null>(null);
  const [scene, setScene] = useState("");
  const proj = p.projects.find((x) => x.id === projectId);
  return (
    <div className="stack">
      <div className="notice info">
        Google Flow’ning ommaviy API’si yo‘q. Shuning uchun: 1) bu yerda sahnalar uchun prompt paketi tayyorlanadi, 2) siz uni Flow’da ishlatasiz,
        3) natija videoni shu yerga yuklaysiz — u loyihaga bog‘langan yangi asset bo‘lib saqlanadi va montajda ishlatiladi.
      </div>
      <div className="field"><label>Loyiha</label>
        <select value={projectId} onChange={(e) => { setProjectId(e.target.value); setPack(null); }}><option value="">—</option>{p.projects.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></div>
      {projectId ? (
        <ActionButton disabled={!p.ai && !proj?.hasScript ? "AI kaliti yoki loyiha ssenariysi kerak" : false} refresh={false}
          action={() => api(`/api/projects/${projectId}/flow-pack`, { method: "POST" })} onDone={(r) => setPack(r as any)}>
          1. Prompt paketini tayyorlash
        </ActionButton>
      ) : null}
      {pack ? (
        <div>
          <div className="small muted">manba: {pack.source}</div>
          {pack.prompts.map((x) => (
            <div key={x.scene} className="card" style={{ padding: 12, marginTop: 8 }}>
              <div className="row between"><b>{x.scene}</b><button className="btn sm" onClick={() => navigator.clipboard.writeText(x.prompt)}>Nusxa</button></div>
              <div className="small" style={{ marginTop: 6 }}>{x.prompt}</div>
            </div>
          ))}
        </div>
      ) : null}
      {projectId ? (
        <div className="card" style={{ padding: 14 }}>
          <h3>3. Flow natijasini yuklash</h3>
          <div className="grid g2">
            <input type="file" accept="video/*" multiple onChange={(e) => setFiles(e.target.files)} />
            <input className="input" placeholder="qaysi sahna uchun (ixtiyoriy)" value={scene} onChange={(e) => setScene(e.target.value)} />
          </div>
          <div style={{ marginTop: 10 }}>
            <ActionButton className="btn primary" disabled={!files?.length} action={async () => {
              const fd = new FormData();
              for (const f of Array.from(files!)) fd.append("file", f);
              fd.set("projectId", projectId);
              fd.set("source", "flow-assisted");
              const pr = pack?.prompts.find((x) => x.scene === scene)?.prompt;
              if (pr) fd.set("prompt", pr);
              await api("/api/assets", { method: "POST", body: fd });
            }}>Yuklash</ActionButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
