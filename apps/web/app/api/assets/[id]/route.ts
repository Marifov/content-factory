import { rmSync } from "node:fs";
import { dirname } from "node:path";
import { assetFile } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

export async function PATCH(req: Request, { params }: P) {
  try {
    const s = await db();
    const b = await body(req);
    const patch: Record<string, unknown> = {};
    for (const k of ["name", "brandId", "projectId"] as const) if (k in b) patch[k] = b[k] || undefined;
    return ok(await s.update("assets", params.id, patch));
  } catch (e) {
    return fail(e);
  }
}

/** Removes the asset from the library. Refused while a project timeline still uses it. */
export async function DELETE(_: Request, { params }: P) {
  try {
    const s = await db();
    const a = await s.get("assets", params.id);
    if (!a) return fail(new Error("topilmadi"), 404);
    const users = await s.list("projects", (p) => JSON.stringify(p.timeline ?? {}).includes(a.path));
    if (users.length) throw new Error(`ishlatilmoqda: ${users.map((p) => p.title).join(", ")}`);
    try {
      rmSync(dirname(assetFile(a)), { recursive: true, force: true });
    } catch {}
    await s.remove("assets", a.id);
    return ok({ deleted: a.id });
  } catch (e) {
    return fail(e);
  }
}
