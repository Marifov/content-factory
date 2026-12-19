// Player preview loads the same bundled fonts as the renderer (staticFile("fonts/...")).
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "../../../packages/render-core/public/fonts");
const dst = join(here, "../public/fonts");
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
console.log("fonts →", dst);
