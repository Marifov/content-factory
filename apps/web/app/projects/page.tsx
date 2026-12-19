import Link from "next/link";
import { db } from "@/lib/server";
import { Status } from "@/components/ui";
import { NewProjectForm } from "@/components/NewProjectForm";

export const dynamic = "force-dynamic";

export default async function Projects({ searchParams }: { searchParams: { new?: string; brand?: string } }) {
  const s = await db();
  const [projects, brands] = await Promise.all([s.list("projects"), s.list("brands")]);
  const list = searchParams.brand ? projects.filter((p) => p.brandId === searchParams.brand) : projects;
  const brandName = (id?: string) => brands.find((b) => b.id === id)?.name ?? "—";
  return (
    <>
      <div className="head">
        <div>
          <h1>Loyihalar</h1>
          <p className="sub">Har loyiha: brif → ssenariy → montaj rejasi → render → tasdiq → e‘lon.</p>
        </div>
        {!searchParams.new ? <NewProjectForm brands={brands} /> : null}
      </div>
      {searchParams.new ? <NewProjectForm brands={brands} open /> : null}
      <div className="row" style={{ marginBottom: 12 }}>
        <Link className={`badge ${!searchParams.brand ? "info" : ""}`} href="/projects">Hammasi</Link>
        {brands.map((b) => (
          <Link key={b.id} className={`badge ${searchParams.brand === b.id ? "info" : ""}`} href={`/projects?brand=${b.id}`}>{b.name}</Link>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="empty">Loyiha yo‘q. Yangi loyiha yarating yoki shablondan boshlang.</div>
      ) : (
        <div className="card tablewrap">
          <table>
            <thead><tr><th>Loyiha</th><th>Brend</th><th>Rejim</th><th>Kategoriya</th><th>Holat</th><th>Yangilangan</th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/projects/${p.id}`}><b>{p.title}</b></Link></td>
                  <td>{brandName(p.brandId)}</td>
                  <td>{p.mode} · {p.format}</td>
                  <td>
                    {p.category}
                    {p.approval.required ? <span className={`badge ${p.approval.approved ? "ok" : "warn"}`} style={{ marginLeft: 6 }}>{p.approval.approved ? "tasdiqlangan" : "tasdiq kerak"}</span> : null}
                  </td>
                  <td><Status s={p.status} /></td>
                  <td className="small muted">{new Date(p.updatedAt).toLocaleString("uz-UZ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
