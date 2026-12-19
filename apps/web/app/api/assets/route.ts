import { saveAssetBytes } from "@content-factory/store";
import { probeDuration } from "@content-factory/render-core/src/audio/media";
import { assetFile } from "@content-factory/store";
import { db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BYTES = 1024 * 1024 * 1024; // 1 GB per upload

export async function GET(req: Request) {
  const u = new URL(req.url);
  const brand = u.searchParams.get("brandId");
  const project = u.searchParams.get("projectId");
  const kind = u.searchParams.get("kind");
  const s = await db();
  return ok(
    await s.list("assets", (a) => (!brand || a.brandId === brand) && (!project || a.projectId === project) && (!kind || a.kind === kind)),
  );
}

/** multipart upload: file(s) + optional brandId / projectId / source / parentAssetId */
export async function POST(req: Request) {
  try {
    const fd = await req.formData();
    const files = fd.getAll("file").filter((f): f is File => typeof f !== "string");
    if (!files.length) throw new Error("fayl tanlanmagan");
    const source = fd.get("source") === "flow-assisted" ? "flow-assisted" : fd.get("source") === "reference" ? "reference" : "upload";
    const out = [];
    for (const f of files) {
      if (f.size > MAX_BYTES) throw new Error(`${f.name}: 1 GB dan katta`);
      const a = await saveAssetBytes(new Uint8Array(await f.arrayBuffer()), {
        name: f.name,
        source,
        brandId: (fd.get("brandId") as string) || undefined,
        projectId: (fd.get("projectId") as string) || undefined,
        parentAssetId: (fd.get("parentAssetId") as string) || undefined,
        prompt: (fd.get("prompt") as string) || undefined,
      });
      if (a.kind === "video" || a.kind === "audio") {
        const d = await probeDuration(assetFile(a)).catch(() => undefined);
        if (d) out.push(await (await db()).update("assets", a.id, { durationSec: d }));
        else out.push(a);
      } else out.push(a);
    }
    return ok(out, 201);
  } catch (e) {
    return fail(e);
  }
}
