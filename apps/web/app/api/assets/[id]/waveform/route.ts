import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { assetFile } from "@content-factory/store";
import { FFMPEG, run } from "@content-factory/render-core/src/audio/media";
import { db, fail } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Audio waveform PNG of any audio/video asset (cached next to the file). */
export async function GET(_: Request, { params }: { params: { id: string } }) {
  try {
    const s = await db();
    const a = await s.get("assets", params.id);
    if (!a || (a.kind !== "audio" && a.kind !== "video")) return fail(new Error("audio yo'q"), 404);
    const src = assetFile(a);
    const png = join(dirname(src), ".waveform.png");
    if (!existsSync(png)) {
      await run(FFMPEG, [
        "-y", "-v", "error", "-i", src, "-filter_complex",
        "aformat=channel_layouts=mono,showwavespic=s=1600x160:colors=0x6E8BFF", "-frames:v", "1", png,
      ]);
    }
    return new Response(readFileSync(png), { headers: { "content-type": "image/png", "cache-control": "max-age=3600" } });
  } catch (e) {
    return fail(e);
  }
}
