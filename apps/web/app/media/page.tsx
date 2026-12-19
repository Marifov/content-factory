import { db } from "@/lib/server";
import { MediaLibrary } from "@/components/MediaLibrary";

export const dynamic = "force-dynamic";

export default async function MediaPage({ searchParams }: { searchParams: { project?: string; brand?: string; kind?: string } }) {
  const s = await db();
  const [assets, brands, projects] = await Promise.all([s.list("assets"), s.list("brands"), s.list("projects")]);
  const list = assets.filter(
    (a) => (!searchParams.project || a.projectId === searchParams.project) && (!searchParams.brand || a.brandId === searchParams.brand) && (!searchParams.kind || a.kind === searchParams.kind),
  );
  const total = assets.reduce((n, a) => n + a.size, 0);
  return (
    <>
      <div className="head">
        <div>
          <h1>Media Library</h1>
          <p className="sub">{assets.length} fayl · {(total / 1e6).toFixed(1)} MB. Originallar o‘zgartirilmaydi; generatsiya va renderlar alohida asset.</p>
        </div>
      </div>
      <MediaLibrary
        assets={list}
        brands={brands.map((b) => ({ id: b.id, name: b.name }))}
        projects={projects.map((p) => ({ id: p.id, title: p.title }))}
        filter={searchParams}
      />
    </>
  );
}
