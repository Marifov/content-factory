import { config } from "@content-factory/orchestrator";
import { db } from "@/lib/server";
import { AutoRefresh } from "@/components/ui";
import { Studio } from "@/components/Studio";
import { JobList } from "@/components/JobList";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const s = await db();
  const [projects, brands, images, jobs, generated] = await Promise.all([
    s.list("projects"),
    s.list("brands"),
    s.list("assets", (a) => a.kind === "image"),
    s.list("jobs", (j) => j.type === "veo" || j.type === "openai-image"),
    s.list("assets", (a) => a.source === "veo" || a.source === "openai-image" || a.source === "flow-assisted"),
  ]);
  return (
    <>
      <AutoRefresh active={jobs.some((j) => j.status === "queued" || j.status === "running")} ms={5000} />
      <div className="head">
        <div>
          <h1>AI Video Studio</h1>
          <p className="sub">Generativ video va rasm. Har generatsiya yangi asset bo‘lib saqlanadi — original fayllar hech qachon o‘zgarmaydi.</p>
        </div>
      </div>
      <Studio
        projects={projects.map((p) => ({ id: p.id, title: p.title, hasScript: !!p.script }))}
        brands={brands.map((b) => ({ id: b.id, name: b.name }))}
        images={images.map((a) => ({ id: a.id, name: a.name }))}
        veo={!!config.veo.key()}
        openai={!!config.openai.key()}
        ai={!!(config.anthropic.key() || config.openai.key())}
        veoModel={config.veo.model()}
      />
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card"><h2>Generatsiya joblari</h2><JobList jobs={jobs} /></div>
        <div className="card">
          <h2>Generatsiya qilingan assetlar</h2>
          {generated.length === 0 ? <div className="empty">Hali yo‘q</div> : (
            <div className="thumbs">
              {generated.map((a) => (
                <div key={a.id} className="thumb">
                  <div className="media">{a.kind === "video" ? <video src={`/assets/${a.path}`} muted controls preload="metadata" /> : <img src={`/assets/${a.path}`} alt={a.name} />}</div>
                  <div className="meta"><span className="badge info">{a.source}</span><div className="muted" style={{ marginTop: 4 }}>{a.prompt?.slice(0, 80)}</div></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
