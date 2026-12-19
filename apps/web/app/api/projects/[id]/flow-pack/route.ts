import { flowPromptPack } from "@content-factory/orchestrator";
import { db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Flow Assisted: prompts to paste into Google Flow. Results come back via Media Library upload. */
export async function POST(_: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    return ok(await flowPromptPack(p, p.script));
  } catch (e) {
    return fail(e);
  }
}
