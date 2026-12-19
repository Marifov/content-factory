import { validateTimeline } from "@content-factory/schema";
import { enqueue } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    if (!p.timeline) throw new Error("loyihada timeline yo'q");
    const tl = validateTimeline(p.timeline);
    const b = (await body(req).catch(() => ({}))) as { scene?: string };
    if (b.scene && !tl.scenes.some((x) => x.id === b.scene)) throw new Error(`sahna topilmadi: ${b.scene}`);
    const active = await s.list("jobs", (j) => j.projectId === p.id && j.type === "render" && (j.status === "queued" || j.status === "running"));
    if (active.length && !b.scene) throw new Error("bu loyiha allaqachon render navbatida");
    return ok(await enqueue("render", { projectId: p.id, scene: b.scene }, { projectId: p.id }), 202);
  } catch (e) {
    return fail(e);
  }
}
