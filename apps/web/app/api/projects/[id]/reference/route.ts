import { enqueue } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    const { assetId } = await body<{ assetId: string }>(req);
    const a = await s.get("assets", String(assetId));
    if (!a || a.kind !== "video") throw new Error("referens uchun video asset tanlang");
    return ok(await enqueue("reference", { projectId: p.id, assetId: a.id }, { projectId: p.id }), 202);
  } catch (e) {
    return fail(e);
  }
}
