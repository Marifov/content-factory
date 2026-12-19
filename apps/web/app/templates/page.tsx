import { db } from "@/lib/server";
import { TemplateCard } from "@/components/TemplateCard";

export const dynamic = "force-dynamic";

export default async function Templates() {
  const s = await db();
  const [templates, brands] = await Promise.all([s.list("templates"), s.list("brands")]);
  return (
    <>
      <div className="head">
        <div>
          <h1>Template Library</h1>
          <p className="sub">Shablondan yangi loyiha yaratiladi (shablon o‘zgarmaydi). O‘z loyihangizni Workspace → Tarix bo‘limidan shablon qiling.</p>
        </div>
      </div>
      {templates.length === 0 ? <div className="empty">Shablon yo‘q</div> : (
        <div className="grid g3">
          {templates.map((t) => <TemplateCard key={t.id} t={{ id: t.id, name: t.name, description: t.description, format: t.format, builtIn: t.builtIn, scenes: (t.timeline as any).scenes?.length ?? 0, timeline: t.timeline }} brands={brands.map((b) => ({ id: b.id, name: b.name }))} />)}
        </div>
      )}
    </>
  );
}
