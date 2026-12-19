import { enqueue, NEEDS_APPROVAL } from "@content-factory/store";
import { config, NotConfiguredError } from "@content-factory/orchestrator";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!config.telegram.token() || !config.telegram.publishChatId()) {
      throw new NotConfiguredError("Telegram e'lon", ["TELEGRAM_BOT_TOKEN", "TELEGRAM_PUBLISH_CHAT_ID"]);
    }
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    if (NEEDS_APPROVAL.includes(p.category) && !p.approval.approved) {
      throw new Error("Tibbiy / yangilik kontenti inson tasdig'isiz e'lon qilinmaydi");
    }
    const b = (await body(req).catch(() => ({}))) as { caption?: string };
    return ok(await enqueue("publish", { projectId: p.id, caption: b.caption }, { projectId: p.id }), 202);
  } catch (e) {
    return fail(e);
  }
}
