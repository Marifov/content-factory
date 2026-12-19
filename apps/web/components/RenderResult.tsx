"use client";
import { useEffect, useState } from "react";
import type { Asset, Job } from "@content-factory/store";

export function RenderResult({ job }: { job: Job }) {
  const [asset, setAsset] = useState<Asset | null>(null);
  const assetId = job.result?.assetId as string | undefined;
  useEffect(() => {
    if (!assetId) return;
    fetch(`/api/assets?kind=video`).then((r) => r.json()).then((list: Asset[]) => setAsset(list.find((a) => a.id === assetId) ?? null));
  }, [assetId]);
  const qc = (job.result?.qc as { name: string; ok: boolean; detail: string; scene?: string }[]) ?? [];
  const failed = qc.filter((c) => !c.ok);
  return (
    <div className="card">
      <div className="row between">
        <h3>{job.payload?.scene ? `Sahna: ${String(job.payload.scene)}` : "To‘liq video"} · {Number(job.result?.seconds ?? 0).toFixed(1)}s</h3>
        <span className={`badge ${job.result?.qcPassed ? "ok" : "err"}`}>QC {job.result?.qcPassed ? "o‘tdi" : `o‘tmadi (${failed.length})`}</span>
      </div>
      <div className="grid g2">
        <div>
          {asset ? (
            <>
              <video src={`/assets/${asset.path}`} controls style={{ width: "100%", maxHeight: 520, borderRadius: 12, background: "#000" }} />
              <img src={`/api/assets/${asset.id}/waveform`} alt="audio waveform" style={{ width: "100%", height: 56, marginTop: 8, borderRadius: 8, background: "var(--bg2)" }} />
              <div className="row" style={{ marginTop: 8 }}>
                <a className="btn sm" href={`/assets/${asset.path}`} download={asset.name}>Yuklab olish</a>
                <span className="small muted">{(asset.size / 1e6).toFixed(1)} MB · render {(Number(job.result?.renderMs ?? 0) / 1000).toFixed(0)}s</span>
              </div>
            </>
          ) : <div className="empty">fayl yuklanmoqda…</div>}
        </div>
        <div className="tablewrap" style={{ maxHeight: 560, overflowY: "auto" }}>
          <table>
            <tbody>
              {qc.map((c, i) => (
                <tr key={i}>
                  <td style={{ width: 18 }}>{c.ok ? <span className="okc">✔</span> : <span className="err">✘</span>}</td>
                  <td><b className="small">{c.name}</b>{c.scene ? <span className="small muted"> [{c.scene}]</span> : null}<div className="small muted">{c.detail}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {failed.some((c) => c.scene) ? (
            <div className="notice info small" style={{ marginTop: 8 }}>
              Muammoli sahnalar: {[...new Set(failed.filter((c) => c.scene).map((c) => c.scene))].join(", ")} — “Sahnani render” bilan faqat shularni qayta ishlang.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
