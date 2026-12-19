import { validateTimeline } from "@content-factory/schema";
import { NEEDS_APPROVAL } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

export async function GET(_: Request, { params }: P) {
  const s = await db();
  const p = await s.get("projects", params.id);
  return p ? ok(p) : fail(new Error("topilmadi"), 404);
}

/** Edit fields; a new timeline is validated and stored as a revision. */
export async function PATCH(req: Request, { params }: P) {
  try {
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    const b = await body(req);
    const patch: Record<string, unknown> = {};
    for (const k of ["title", "brief", "mode", "format", "brandId", "targetSeconds"] as const) if (k in b) patch[k] = b[k];
    if ("category" in b) {
      patch.category = b.category;
      patch.approval = { ...p.approval, required: NEEDS_APPROVAL.includes(b.category) };
    }
    if ("timeline" in b) {
      validateTimeline(b.timeline); // throws a readable 422 on any schema violation
      patch.timeline = b.timeline;
      if (p.status === "draft") patch.status = "ready";
      await s.put("revisions", {
        projectId: p.id, kind: "timeline", source: "user", note: String(b.note ?? "qo'lda tahrir"), data: b.timeline,
      });
      // a changed video needs a fresh approval
      if (p.approval.approved) patch.approval = { ...p.approval, approved: false, by: undefined, at: undefined };
    }
    return ok(await s.update("projects", p.id, patch));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_: Request, { params }: P) {
  const s = await db();
  await s.remove("projects", params.id);
  return ok({ deleted: params.id });
}
