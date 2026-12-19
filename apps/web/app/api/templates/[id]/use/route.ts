import { NEEDS_APPROVAL } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

/** New project from a template (the template itself is never modified). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const t = await s.get("templates", params.id);
    if (!t) return fail(new Error("shablon topilmadi"), 404);
    const b = (await body(req).catch(() => ({}))) as { title?: string; brandId?: string; category?: any };
    const category = ["general", "news", "medical", "ads", "education"].includes(b.category) ? b.category : "general";
    const timeline = structuredClone(t.timeline) as any;
    const title = b.title?.trim() || t.name;
    timeline.meta = { ...timeline.meta, title };
    const p = await s.put("projects", {
      title,
      brandId: b.brandId || undefined,
      format: t.format,
      mode: "STANDARD",
      category,
      brief: `Shablondan: ${t.name}`,
      targetSeconds: 30,
      status: "ready",
      timeline,
      approval: { required: NEEDS_APPROVAL.includes(category), approved: false },
    });
    await s.put("revisions", { projectId: p.id, kind: "timeline", source: "template", note: `shablon: ${t.name}`, data: timeline });
    return ok(p, 201);
  } catch (e) {
    return fail(e);
  }
}
