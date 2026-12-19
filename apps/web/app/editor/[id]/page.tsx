import Link from "next/link";
import { notFound } from "next/navigation";
import { providerStatus } from "@content-factory/orchestrator";
import { db } from "@/lib/server";
import { ClientEditor as Editor } from "@/components/ClientEditor";

export const dynamic = "force-dynamic";

export default async function EditorPage({ params }: { params: { id: string } }) {
  const s = await db();
  const p = await s.get("projects", params.id);
  if (!p) notFound();
  const assets = await s.list("assets", (a) => a.kind === "image" || a.kind === "video");
  const ai = providerStatus().some((x) => (x.id === "anthropic" || x.id === "openai") && x.configured);
  return (
    <>
      <div className="head">
        <div>
          <div className="small muted"><Link href={`/projects/${p.id}`}>← {p.title}</Link></div>
          <h1>Video Editor</h1>
        </div>
      </div>
      {p.timeline ? (
        <Editor projectId={p.id} initial={p.timeline} assets={assets} ai={ai} />
      ) : (
        <div className="empty">Bu loyihada timeline yo‘q. Loyiha sahifasida AI bilan yarating yoki shablondan boshlang.</div>
      )}
    </>
  );
}
