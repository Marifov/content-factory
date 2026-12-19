import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Human approval (required before publishing news / medical content). */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    const b = await body<{ by?: string; note?: string; approved?: boolean }>(req);
    const by = (b.by ?? "").trim();
    if (b.approved !== false && !by) throw new Error("tasdiqlovchi ismini kiriting");
    if (b.approved !== false && !p.lastRenderJobId) throw new Error("avval videoni render qiling va ko'rib chiqing");
    const approval =
      b.approved === false
        ? { ...p.approval, approved: false, by: undefined, at: undefined, note: b.note }
        : { ...p.approval, approved: true, by: by.slice(0, 80), at: new Date().toISOString(), note: b.note?.slice(0, 500) };
    return ok(await s.update("projects", p.id, { approval }));
  } catch (e) {
    return fail(e);
  }
}
