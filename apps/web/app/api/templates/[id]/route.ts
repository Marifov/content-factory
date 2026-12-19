import { db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const t = await s.get("templates", params.id);
    if (!t) return fail(new Error("topilmadi"), 404);
    if (t.builtIn) throw new Error("ichki shablonni o'chirib bo'lmaydi");
    await s.remove("templates", t.id);
    return ok({ deleted: t.id });
  } catch (e) {
    return fail(e);
  }
}
