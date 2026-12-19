"use client";
import type { Job } from "@content-factory/store";
import { ActionButton, api, Status } from "./ui";

const TYPE: Record<string, string> = {
  render: "Render", "ai-generate": "AI generatsiya", "ai-edit": "AI tahrir", veo: "Veo video", "openai-image": "AI rasm",
  reference: "Referens tahlil", tts: "Ovoz", publish: "E‘lon",
};

export function JobList({ jobs, limit = 8 }: { jobs: Job[]; limit?: number }) {
  if (!jobs.length) return <div className="empty">Hali job yo‘q</div>;
  return (
    <div className="stack">
      {jobs.slice(0, limit).map((j) => (
        <details key={j.id} className="card" style={{ padding: 12 }} open={j.status === "running" || j.status === "failed"}>
          <summary style={{ cursor: "pointer", listStyle: "none" }}>
            <div className="row between">
              <span><b>{TYPE[j.type] ?? j.type}</b>{j.payload?.scene ? ` · sahna ${String(j.payload.scene)}` : ""} <span className="small muted">{new Date(j.createdAt).toLocaleTimeString("uz-UZ")}</span></span>
              <Status s={j.status} />
            </div>
            {j.status === "running" ? <div className="bar" style={{ marginTop: 8 }}><span style={{ width: `${j.progress}%` }} /></div> : null}
          </summary>
          {j.error ? <div className="notice err small" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{j.error}</div> : null}
          {j.log.length ? <pre style={{ whiteSpace: "pre-wrap", color: "var(--muted)", maxHeight: 220, overflow: "auto", margin: "8px 0 0" }}>{j.log.slice(-40).join("\n")}</pre> : null}
          <div className="row" style={{ marginTop: 8 }}>
            {j.status === "queued" ? <ActionButton className="btn sm" action={() => api(`/api/jobs/${j.id}`, { method: "POST", json: { action: "cancel" } })}>Bekor qilish</ActionButton> : null}
            {j.status === "failed" || j.status === "cancelled" ? <ActionButton className="btn sm" action={() => api(`/api/jobs/${j.id}`, { method: "POST", json: { action: "retry" } })}>Qayta urinish</ActionButton> : null}
          </div>
        </details>
      ))}
    </div>
  );
}
