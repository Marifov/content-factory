import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

export async function GET(_: Request, { params }: P) {
  const s = await db();
  const j = await s.get("jobs", params.id);
  return j ? ok(j) : fail(new Error("topilmadi"), 404);
}

/** {action:"cancel"} — only queued jobs; {action:"retry"} — failed/cancelled → new queued copy */
export async function POST(req: Request, { params }: P) {
  try {
    const s = await db();
    const j = await s.get("jobs", params.id);
    if (!j) return fail(new Error("topilmadi"), 404);
    const { action } = await body<{ action: string }>(req);
    if (action === "cancel") {
      if (j.status !== "queued") throw new Error("faqat navbatdagi jobni bekor qilish mumkin (ishlayotgani to'xtatilmaydi)");
      return ok(await s.update("jobs", j.id, { status: "cancelled", finishedAt: new Date().toISOString() }));
    }
    if (action === "retry") {
      if (j.status !== "failed" && j.status !== "cancelled") throw new Error("faqat xato yoki bekor qilingan jobni qayta ishga tushirish mumkin");
      return ok(await s.put("jobs", {
        type: j.type, status: "queued", payload: j.payload, progress: 0, log: [`qayta: ${j.id}`],
        projectId: j.projectId, notifyChatId: j.notifyChatId,
      }), 202);
    }
    throw new Error("noma'lum amal");
  } catch (e) {
    return fail(e);
  }
}
