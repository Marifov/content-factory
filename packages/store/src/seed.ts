import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Brand } from "./types";
import { getStore } from "./store";

/**
 * The eight brands from the brief. Only names are seeded — colours are neutral
 * placeholders and NO facts are invented: approved facts, phones, logos and
 * standards must be filled in by a person in Brand Memory.
 */
export const BRAND_SEEDS: { id: string; name: string }[] = [
  { id: "ubs-news", name: "UBS NEWS" },
  { id: "ubs-hospital", name: "UBS Hospital" },
  { id: "nxtt", name: "NXTT" },
  { id: "visitca", name: "Visitca" },
  { id: "qutim", name: "QUTIM" },
  { id: "suruv", name: "SURUV" },
  { id: "doim", name: "DOIM" },
  { id: "shoxmarif", name: "Shoxmarif" },
];

export function emptyBrand(name: string): Omit<Brand, "id" | "createdAt" | "updatedAt"> {
  return {
    name,
    colors: { primary: "#2F6BFF", accent: "#FFC83D", text: "#FFFFFF", background: ["#0B1020", "#1A2550"] },
    font: "Inter Display",
    voice: { engine: "espeak-ng", speed: 145 },
    phones: [],
    visualStandards: "",
    approvedFacts: [],
    contentExamples: [],
  };
}

export async function seed(repoRoot: string) {
  const store = getStore();
  const created: string[] = [];
  for (const b of BRAND_SEEDS) {
    if (!(await store.get("brands", b.id))) {
      await store.put("brands", { id: b.id, ...emptyBrand(b.name) });
      created.push(`brand:${b.id}`);
    }
  }
  if (!(await store.get("templates", "m0-demo"))) {
    const timeline = JSON.parse(readFileSync(join(repoRoot, "examples", "m0-demo.json"), "utf8"));
    await store.put("templates", {
      id: "m0-demo",
      name: "M0 demo — 5 sahnali motion",
      description: "Kinetik tipografiya, kartalar, quvur diagrammasi, hisoblagich, outro. Diktor + subtitr.",
      format: "9:16",
      timeline,
      builtIn: true,
    });
    created.push("template:m0-demo");
  }
  return created;
}
