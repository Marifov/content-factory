import { db } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Analytics() {
  const s = await db();
  const [jobs, projects, brands] = await Promise.all([s.list("jobs"), s.list("projects"), s.list("brands")]);
  const renders = jobs.filter((j) => j.type === "render" && j.status === "done" && !j.payload.scene);
  const failedRenders = jobs.filter((j) => j.type === "render" && j.status === "failed");
  const qcPass = renders.filter((j) => j.result?.qcPassed).length;
  const avgMs = renders.length ? renders.reduce((n, j) => n + Number(j.result?.renderMs ?? 0), 0) / renders.length : 0;
  const seconds = renders.reduce((n, j) => n + Number(j.result?.seconds ?? 0), 0);
  const ai = jobs.filter((j) => j.type === "ai-generate");
  const aiOk = ai.filter((j) => j.status === "done");
  const avgAttempts = aiOk.length ? aiOk.reduce((n, j) => n + Number(j.result?.attempts ?? 1), 0) / aiOk.length : 0;

  // renders per day, last 14 days
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const perDay = days.map((d) => renders.filter((j) => j.createdAt.startsWith(d)).length);
  const max = Math.max(1, ...perDay);

  // failing QC checks
  const failCounts = new Map<string, number>();
  for (const j of jobs.filter((j) => j.type === "render" && j.status === "done")) {
    for (const c of (j.result?.qc as { name: string; ok: boolean }[]) ?? []) if (!c.ok) failCounts.set(c.name, (failCounts.get(c.name) ?? 0) + 1);
  }

  return (
    <>
      <div className="head">
        <div>
          <h1>Analytics</h1>
          <p className="sub">Ishlab chiqarish ko‘rsatkichlari (platforma ichidagi haqiqiy ma’lumot). Ijtimoiy tarmoq statistikasi ulanmagan.</p>
        </div>
      </div>
      <div className="grid g4">
        <div className="card"><div className="small muted">Tayyor videolar</div><div className="stat">{renders.length}</div><div className="small muted">{(seconds / 60).toFixed(1)} daqiqa kontent</div></div>
        <div className="card"><div className="small muted">QC o‘tish darajasi</div><div className="stat">{renders.length ? Math.round((qcPass / renders.length) * 100) : 0}%</div><div className="small muted">{qcPass}/{renders.length}</div></div>
        <div className="card"><div className="small muted">O‘rtacha render vaqti</div><div className="stat">{(avgMs / 1000).toFixed(0)}s</div><div className="small muted">{failedRenders.length} ta render xatosi</div></div>
        <div className="card"><div className="small muted">AI generatsiya</div><div className="stat">{aiOk.length}/{ai.length}</div><div className="small muted">o‘rtacha {avgAttempts.toFixed(1)} urinish (validatsiya)</div></div>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Renderlar — so‘nggi 14 kun</h2>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 160 }}>
            {perDay.map((n, i) => (
              <div key={i} style={{ flex: 1, textAlign: "center" }}>
                <div className="small muted">{n || ""}</div>
                <div style={{ height: (n / max) * 130, minHeight: 2, background: "linear-gradient(180deg,var(--primary),var(--primary2))", borderRadius: 4 }} />
                <div className="small muted" style={{ fontSize: 10 }}>{days[i]!.slice(8)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Brendlar bo‘yicha</h2>
          <table><tbody>
            {brands.map((b) => {
              const bp = projects.filter((p) => p.brandId === b.id);
              const br = renders.filter((j) => bp.some((p) => p.id === j.projectId)).length;
              return <tr key={b.id}><td>{b.name}</td><td className="small muted">{bp.length} loyiha</td><td className="small">{br} video</td></tr>;
            })}
          </tbody></table>
        </div>
        <div className="card">
          <h2>Eng ko‘p o‘tmagan QC tekshiruvlari</h2>
          {failCounts.size === 0 ? <p className="muted small">Hozircha yo‘q.</p> : (
            <table><tbody>{[...failCounts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => <tr key={k}><td><code>{k}</code></td><td>{n}</td></tr>)}</tbody></table>
          )}
        </div>
      </div>
    </>
  );
}
