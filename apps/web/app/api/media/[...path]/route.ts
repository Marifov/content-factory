import { createReadStream, existsSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { Readable } from "node:stream";
import { assetsRoot, mimeOf } from "@content-factory/store";

export const dynamic = "force-dynamic";

/** Streams asset files with HTTP Range support (video seeking). Read-only, sandboxed. */
export async function GET(req: Request, { params }: { params: { path: string[] } }) {
  const root = realpathSync(assetsRoot());
  const rel = params.path.map(decodeURIComponent).join("/");
  if (rel.split("/").includes("..")) return new Response("bad path", { status: 400 });
  const file = join(root, rel);
  if (!existsSync(file)) return new Response("not found", { status: 404 });
  const real = realpathSync(file);
  if (!real.startsWith(root + sep)) return new Response("forbidden", { status: 403 });
  const size = statSync(real).size;
  const type = mimeOf(real);
  const range = req.headers.get("range");
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    let start = m?.[1] ? parseInt(m[1], 10) : 0;
    let end = m?.[2] ? parseInt(m[2], 10) : size - 1;
    if (!m?.[1] && m?.[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
    if (start >= size || end >= size || start > end) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(createReadStream(real, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: {
        "content-type": type,
        "content-length": String(end - start + 1),
        "content-range": `bytes ${start}-${end}/${size}`,
        "accept-ranges": "bytes",
      },
    });
  }
  const stream = Readable.toWeb(createReadStream(real)) as ReadableStream;
  return new Response(stream, { headers: { "content-type": type, "content-length": String(size), "accept-ranges": "bytes" } });
}
