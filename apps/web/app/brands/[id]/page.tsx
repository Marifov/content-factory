import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/server";
import { BrandForm } from "@/components/BrandForm";

export const dynamic = "force-dynamic";

export default async function BrandPage({ params }: { params: { id: string } }) {
  const s = await db();
  const b = await s.get("brands", params.id);
  if (!b) notFound();
  const images = await s.list("assets", (a) => a.kind === "image");
  return (
    <>
      <div className="head">
        <div>
          <div className="small muted"><Link href="/brands">Brand Memory</Link></div>
          <h1>{b.name}</h1>
          <p className="sub">
            <Link href={`/projects?brand=${b.id}`}><u>loyihalar</u></Link> · <Link href={`/media?brand=${b.id}`}><u>media</u></Link>
          </p>
        </div>
      </div>
      <BrandForm brand={b} images={images.map((a) => ({ id: a.id, name: a.name, path: a.path }))} voicelab={!!(process.env.VOICELAB_TTS_URL && process.env.VOICELAB_API_KEY)} />
    </>
  );
}
