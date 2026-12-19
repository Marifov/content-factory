import type { Brand } from "@content-factory/store";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
type P = { params: { id: string } };

const HEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const lines = (v: unknown) =>
  (Array.isArray(v) ? v : String(v ?? "").split("\n")).map((x) => String(x).trim()).filter(Boolean).slice(0, 100);

export async function GET(_: Request, { params }: P) {
  const s = await db();
  const b = await s.get("brands", params.id);
  return b ? ok(b) : fail(new Error("topilmadi"), 404);
}

export async function PUT(req: Request, { params }: P) {
  try {
    const s = await db();
    const cur = await s.get("brands", params.id);
    if (!cur) return fail(new Error("topilmadi"), 404);
    const b = await body<Partial<Brand>>(req);
    const colors = { ...cur.colors, ...(b.colors ?? {}) };
    for (const c of [colors.primary, colors.accent, colors.text, ...colors.background]) {
      if (!HEX.test(c)) throw new Error(`rang noto'g'ri: ${c}`);
    }
    if (colors.background.length < 1 || colors.background.length > 5) throw new Error("fon 1–5 rang");
    const next: Partial<Brand> = {
      name: b.name?.trim() || cur.name,
      colors,
      font: b.font === "Montserrat" ? "Montserrat" : "Inter Display",
      intro: b.intro?.slice(0, 500) || undefined,
      outro: b.outro?.slice(0, 500) || undefined,
      logoAssetId: b.logoAssetId || undefined,
      voice: {
        engine: b.voice?.engine === "voicelab" || b.voice?.engine === "none" ? b.voice.engine : "espeak-ng",
        voiceId: b.voice?.voiceId || undefined,
        speed: Math.min(260, Math.max(80, Number(b.voice?.speed) || 145)),
      },
      phones: lines(b.phones),
      visualStandards: String(b.visualStandards ?? "").slice(0, 4000),
      approvedFacts: lines(b.approvedFacts),
      contentExamples: lines(b.contentExamples),
    };
    return ok(await s.update("brands", cur.id, next));
  } catch (e) {
    return fail(e);
  }
}
