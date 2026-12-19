import { emptyBrand } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await db();
  return ok((await s.list("brands")).sort((a, b) => a.name.localeCompare(b.name)));
}

export async function POST(req: Request) {
  try {
    const { name, id } = await body<{ name: string; id?: string }>(req);
    if (!name?.trim()) throw new Error("brend nomi kerak");
    const slug = (id || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    if (!slug) throw new Error("brend id yaroqsiz");
    const s = await db();
    if (await s.get("brands", slug)) throw new Error("bunday brend bor");
    return ok(await s.put("brands", { id: slug, ...emptyBrand(name.trim()) }), 201);
  } catch (e) {
    return fail(e);
  }
}
