import Link from "next/link";
import { providerStatus } from "@content-factory/orchestrator";
import { db } from "@/lib/server";
import { AutoRefresh, Status } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const s = await db();
  const [projects, jobs, assets] = await Promise.all([s.list("projects"), s.list("jobs"), s.list("assets")]);
  const providers = providerStatus();
  const running = jobs.filter((j) => j.status === "running" || j.status === "queued");
  const renders = jobs.filter((j) => j.type === "render" && j.status === "done");
  const awaiting = projects.filter((p) => p.approval.required && !p.approval.approved && p.lastRenderJobId);
  const aiReady = providers.find((p) => p.id === "anthropic")?.configured || providers.find((p) => p.id === "openai")?.configured;

  return (
    <>
      <AutoRefresh active={running.length > 0} ms={4000} />
      <div className="head">
        <div>
          <h1>Dashboard</h1>
          <p className="sub">Ishlab chiqarish holati — barcha raqamlar bazadagi haqiqiy yozuvlardan.</p>
        </div>
        <div className="row">
          <Link className="btn primary" href="/projects?new=1">+ Yangi loyiha</Link>
          <Link className="btn" href="/templates">Shablondan</Link>
        </div>
      </div>

      {!aiReady ? (
        <div className="notice" style={{ marginBottom: 16 }}>
          AI kalitlari kiritilmagan: brifdan avtomatik video yaratish o‘chiq. Shablon va qo‘lda tahrir, preview, render, QC, oflayn diktor to‘liq ishlaydi.{" "}
          <Link href="/settings"><u>Settings</u></Link>
        </div>
      ) : null}

      <div className="grid g4">
        <div className="card"><div className="muted small">Loyihalar</div><div className="stat">{projects.length}</div></div>
        <div className="card"><div className="muted small">Tayyor renderlar</div><div className="stat">{renders.length}</div></div>
        <div className="card"><div className="muted small">Navbatda / ishlamoqda</div><div className="stat">{running.length}</div></div>
        <div className="card"><div className="muted small">Media fayllar</div><div className="stat">{assets.length}</div></div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="row between"><h2>So‘nggi loyihalar</h2><Link className="small muted" href="/projects">hammasi →</Link></div>
          {projects.length === 0 ? (
            <div className="empty">Hali loyiha yo‘q</div>
          ) : (
            <table>
              <tbody>
                {projects.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/projects/${p.id}`}><b>{p.title}</b></Link><div className="small muted">{p.mode} · {p.format} · {p.brandId ?? "brendsiz"}</div></td>
                    <td style={{ textAlign: "right" }}><Status s={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="stack">
          <div className="card">
            <h2>Tasdiq kutilmoqda</h2>
            {awaiting.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>Tibbiy/yangilik kontenti tasdiq kutmayapti.</p>
            ) : (
              awaiting.map((p) => (
                <div key={p.id} className="row between" style={{ padding: "6px 0" }}>
                  <Link href={`/projects/${p.id}`}>{p.title}</Link>
                  <span className="badge warn">{p.category}</span>
                </div>
              ))
            )}
          </div>
          <div className="card">
            <h2>AI jamoa holati</h2>
            {providers.slice(0, 5).map((p) => (
              <div key={p.id} className="row between" style={{ padding: "5px 0" }}>
                <span>{p.name} <span className="small muted">— {p.role.split("—")[0]}</span></span>
                <span className={`badge ${p.configured ? "ok" : ""}`}>{p.configured ? "ulangan" : "kalit yo‘q"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
