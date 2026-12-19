import { seed } from "@content-factory/store";
import { loadEnv, repoRoot } from "./env";

loadEnv();
const created = await seed(repoRoot());
console.log(created.length ? `yaratildi: ${created.join(", ")}` : "hammasi allaqachon mavjud");
