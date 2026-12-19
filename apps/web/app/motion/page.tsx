import { db } from "@/lib/server";
import { ClientMotion } from "@/components/ClientMotion";

export const dynamic = "force-dynamic";

export default async function MotionPage() {
  const s = await db();
  const projects = await s.list("projects", (p) => !!p.timeline);
  return (
    <>
      <div className="head">
        <div>
          <h1>Motion Studio</h1>
          <p className="sub">Kinetik tipografiya va motion elementlarini jonli sozlang, keyin loyihaga yangi sahna sifatida qo‘shing. API talab qilmaydi.</p>
        </div>
      </div>
      <ClientMotion projects={projects.map((p) => ({ id: p.id, title: p.title, timeline: p.timeline }))} />
    </>
  );
}
