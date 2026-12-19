import { validateTimeline } from "@content-factory/schema";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await db();
  return ok(await s.list("templates"));
}

/** Save a project's current timeline as a template. */
export async function POST(req: Request) {
  try {
    const { projectId, name, description } = await body<{ projectId: string; name: string; description?: string }>(req);
    const s = await db();
    const p = await s.get("projects", projectId);
    if (!p?.timeline) throw new Error("loyihada timeline yo'q");
    const tl = validateTimeline(p.timeline);
    if (!name?.trim()) throw new Error("shablon nomi kerak");
    return ok(
      await s.put("templates", {
        name: name.trim().slice(0, 120),
        description: (description ?? "").slice(0, 500),
        format: tl.meta.format,
        timeline: p.timeline,
        builtIn: false,
      }),
      201,
    );
  } catch (e) {
    return fail(e);
  }
}
