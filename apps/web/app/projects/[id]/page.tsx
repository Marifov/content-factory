import Link from "next/link";
import { notFound } from "next/navigation";
import { providerStatus } from "@content-factory/orchestrator";
import { db } from "@/lib/server";
import { AutoRefresh, Status } from "@/components/ui";
import { Workspace } from "@/components/Workspace";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: { id: string } }) {
  const s = await db();
  const p = await s.get("projects", params.id);
  if (!p) notFound();
  const [brand, jobs, revisions, assets, brands] = await Promise.all([
    p.brandId ? s.get("brands", p.brandId) : null,
    s.list("jobs", (j) => j.projectId === p.id),
    s.list("revisions", (r) => r.projectId === p.id),
    s.list("assets", (a) => a.projectId === p.id || (!!p.brandId && a.brandId === p.brandId)),
    s.list("brands"),
  ]);
  const prov = Object.fromEntries(providerStatus().map((x) => [x.id, x.configured]));
  const active = jobs.some((j) => j.status === "queued" || j.status === "running");
  return (
    <>
      <AutoRefresh active={active} />
      <div className="head">
        <div>
          <div className="small muted"><Link href="/projects">Loyihalar</Link> / {brand?.name ?? "brendsiz"}</div>
          <h1>{p.title}</h1>
          <div className="row">
            <Status s={p.status} />
            <span className="badge">{p.mode}</span>
            <span className="badge">{p.format}</span>
            <span className="badge">{p.category}</span>
            {p.approval.required ? (
              <span className={`badge ${p.approval.approved ? "ok" : "warn"}`}>{p.approval.approved ? `tasdiqlagan: ${p.approval.by}` : "inson tasdig‘i kerak"}</span>
            ) : null}
          </div>
        </div>
        <div className="row">
          {p.timeline ? <Link className="btn" href={`/editor/${p.id}`}>Video Editor</Link> : null}
          <Link className="btn" href={`/assistant?project=${p.id}`}>AI Assistant</Link>
        </div>
      </div>
      <Workspace
        project={p}
        brand={brand}
        brands={brands.map((b) => ({ id: b.id, name: b.name }))}
        jobs={jobs}
        revisions={revisions}
        assets={assets}
        providers={{ ai: !!(prov.anthropic || prov.openai), claude: !!prov.anthropic, gemini: !!prov.gemini, telegram: !!prov.telegram && !!process.env.TELEGRAM_PUBLISH_CHAT_ID }}
      />
    </>
  );
}
