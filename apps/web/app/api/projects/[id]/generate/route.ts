import { enqueue } from "@content-factory/store";
import { config, NotConfiguredError } from "@content-factory/orchestrator";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!config.anthropic.key() && !config.openai.key()) {
      throw new NotConfiguredError("AI generatsiya (Claude yoki ChatGPT)", ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"]);
    }
    const s = await db();
    const p = await s.get("projects", params.id);
    if (!p) return fail(new Error("topilmadi"), 404);
    if (!p.brief.trim()) throw new Error("avval brif yozing");
    const b = await body(req).catch(() => ({}));
    const job = await enqueue("ai-generate", { projectId: p.id, render: !!(b as any).render }, { projectId: p.id });
    return ok(job, 202);
  } catch (e) {
    return fail(e);
  }
}
