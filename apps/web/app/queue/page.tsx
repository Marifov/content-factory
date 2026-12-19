import Link from "next/link";
import { db } from "@/lib/server";
import { AutoRefresh } from "@/components/ui";
import { JobList } from "@/components/JobList";

export const dynamic = "force-dynamic";

export default async function Queue({ searchParams }: { searchParams: { status?: string } }) {
  const s = await db();
  const [jobs, projects] = await Promise.all([s.list("jobs"), s.list("projects")]);
  const list = searchParams.status ? jobs.filter((j) => j.status === searchParams.status) : jobs;
  const count = (st: string) => jobs.filter((j) => j.status === st).length;
  const active = count("queued") + count("running") > 0;
  // a queue with jobs that never start usually means the worker is not running
  const stale = jobs.filter((j) => j.status === "queued" && Date.now() - new Date(j.createdAt).getTime() > 60_000);
  return (
    <>
      <AutoRefresh active={active} />
      <div className="head">
        <div>
          <h1>Production Queue</h1>
          <p className="sub">Render, AI, Veo, ovoz va e‘lon joblari. Worker: <code>npm run worker</code>.</p>
        </div>
      </div>
      {stale.length ? <div className="notice" style={{ marginBottom: 14 }}>{stale.length} ta job 1 daqiqadan beri navbatda — worker ishlayotganini tekshiring.</div> : null}
      <div className="row" style={{ marginBottom: 14 }}>
        {[["", `Hammasi (${jobs.length})`], ["queued", `Navbatda (${count("queued")})`], ["running", `Ishlamoqda (${count("running")})`], ["done", `Tayyor (${count("done")})`], ["failed", `Xato (${count("failed")})`]].map(([k, l]) => (
          <Link key={k} href={k ? `/queue?status=${k}` : "/queue"} className={`badge ${(searchParams.status ?? "") === k ? "info" : ""}`}>{l}</Link>
        ))}
      </div>
      <div className="grid g2">
        <div className="card"><JobList jobs={list} limit={50} /></div>
        <div className="card">
          <h2>Loyihalar bo‘yicha</h2>
          <table><tbody>
            {projects.filter((p) => jobs.some((j) => j.projectId === p.id)).slice(0, 30).map((p) => {
              const pj = jobs.filter((j) => j.projectId === p.id);
              return (
                <tr key={p.id}>
                  <td><Link href={`/projects/${p.id}`}>{p.title}</Link></td>
                  <td className="small muted">{pj.length} job · {pj.filter((j) => j.status === "failed").length} xato</td>
                </tr>
              );
            })}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
