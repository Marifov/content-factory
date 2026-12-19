import { enqueue } from "@content-factory/store";
import { config, NotConfiguredError } from "@content-factory/orchestrator";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

/** AI text-command edit ("sarlavhani kattaroq qil") → validated new revision. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!config.anthropic.key() && !config.openai.key()) {
      throw new NotConfiguredError("AI tahrir (Claude)", ["ANTHROPIC_API_KEY"]);
    }
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    if (!p.timeline) throw new Error("avval timeline yarating");
    const { instruction } = await body<{ instruction: string }>(req);
    if (!instruction?.trim()) throw new Error("buyruq bo'sh");
    return ok(await enqueue("ai-edit", { projectId: p.id, instruction: instruction.slice(0, 2000) }, { projectId: p.id }), 202);
  } catch (e) {
    return fail(e);
  }
}
