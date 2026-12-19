import { validateTimeline } from "@content-factory/schema";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

export async function GET(_: Request, { params }: P) {
  const s = await db();
  return ok(await s.list("revisions", (r) => r.projectId === params.id));
}

/** Restore an earlier revision (creates a new revision, history is never rewritten). */
export async function POST(req: Request, { params }: P) {
  try {
    const s = await db();
    const { revisionId } = await body<{ revisionId: string }>(req);
    const r = await s.get("revisions", revisionId);
    if (!r || r.projectId !== params.id) throw new Error("revision topilmadi");
    if (r.kind === "timeline") {
      validateTimeline(r.data);
      await s.put("revisions", { projectId: params.id, kind: "timeline", source: "user", note: `tiklandi: ${r.note}`, data: r.data });
      return ok(await s.update("projects", params.id, { timeline: r.data as any }));
    }
    return ok(await s.update("projects", params.id, { script: r.data as any }));
  } catch (e) {
    return fail(e);
  }
}
