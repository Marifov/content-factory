import { NEEDS_APPROVAL, type Category, type Mode } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await db();
  return ok(await s.list("projects"));
}

const MODES: Mode[] = ["STANDARD", "PRO", "CINEMA"];
const CATS: Category[] = ["general", "news", "medical", "ads", "education"];
const FORMATS = ["9:16", "1:1", "16:9"] as const;

export async function POST(req: Request) {
  try {
    const b = await body(req);
    const title = String(b.title ?? "").trim();
    if (!title) throw new Error("sarlavha kerak");
    const category: Category = CATS.includes(b.category) ? b.category : "general";
    const s = await db();
    if (b.brandId && !(await s.get("brands", String(b.brandId)))) throw new Error("brend topilmadi");
    const p = await s.put("projects", {
      title: title.slice(0, 160),
      brandId: b.brandId || undefined,
      format: FORMATS.includes(b.format) ? b.format : "9:16",
      mode: MODES.includes(b.mode) ? b.mode : "STANDARD",
      category,
      brief: String(b.brief ?? "").slice(0, 8000),
      targetSeconds: Math.min(300, Math.max(5, Number(b.targetSeconds) || 30)),
      status: "draft",
      approval: { required: NEEDS_APPROVAL.includes(category), approved: false },
    });
    return ok(p, 201);
  } catch (e) {
    return fail(e);
  }
}
