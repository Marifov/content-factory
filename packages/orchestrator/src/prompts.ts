import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Asset, Brand, Mode, Project, ReferenceAnalysis, Script } from "@content-factory/store";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

let schemaSrc: string | null = null;
/** The real schema source is the most precise spec we can give the model. */
export function timelineSpec() {
  schemaSrc ??= read("packages/schema/src/index.ts");
  return schemaSrc;
}
let example: string | null = null;
export function timelineExample() {
  example ??= read("examples/m0-demo.json");
  return example;
}

export const MODE_RULES: Record<Mode, string> = {
  STANDARD:
    "STANDARD: tezkor montaj. 3–6 sahna, har sahnada 2–6 qatlam, oddiy enter presetlar (fade, slideUp, pop), subtitr va musiqa. Murakkab keyframe treklar shart emas.",
  PRO:
    "PRO: individual motion dizayn. Kinetik tipografiya (words/chars), ko'p qatlamli kompozitsiya, spring animatsiyalar, keyframe treklar (progress, glow, scale, rotate), har sahnada boshqacha kompozitsiya, mos SFX va transitionlar.",
  CINEMA:
    "CINEMA: kinematografik. Mavjud generativ/real video assetlardan video qatlam sifatida keng foydalan (Ken Burns, trim), chuqur ranglar (look: contrast, vignette, grain), sekin kamera harakatiga o'xshash scale/x/y treklar, riser/impact SFX, zoom/fade transitionlar. 3D va rotoscoping hali dvigatelda yo'q — ularni ishlatma.",
};

export function brandBlock(b?: Brand | null) {
  if (!b) return "Brend: ko'rsatilmagan (neytral uslub).";
  return [
    `Brend: ${b.name}`,
    `Ranglar: primary ${b.colors.primary}, accent ${b.colors.accent}, matn ${b.colors.text}, fon ${b.colors.background.join(" → ")}`,
    `Shrift: ${b.font}`,
    b.intro ? `Intro: ${b.intro}` : "",
    b.outro ? `Outro: ${b.outro}` : "",
    b.phones.length ? `Telefon raqamlari (faqat shular): ${b.phones.join(", ")}` : "Telefon raqami: YO'Q — hech qanday raqam yozma.",
    b.visualStandards ? `Vizual standartlar: ${b.visualStandards}` : "",
    b.approvedFacts.length
      ? `Tasdiqlangan faktlar (brend haqida FAQAT shularni fakt sifatida ayt):\n- ${b.approvedFacts.join("\n- ")}`
      : "Tasdiqlangan faktlar yo'q — brend haqida raqam, yutuq, sana yoki da'vo O'YLAB TOPMA.",
    b.contentExamples.length ? `Kontent namunalari:\n- ${b.contentExamples.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function referenceBlock(r?: ReferenceAnalysis) {
  if (!r) return "";
  const m = r.measured;
  return [
    "Referens video tahlili (ritmni va uslubni o'rgan, lekin nusxa ko'chirma — original kompozitsiya yarat):",
    `- davomiylik ${m.durationSec.toFixed(1)}s, kesishlar ${m.cuts.length}, o'rtacha kadr ${m.avgShotSec.toFixed(2)}s, daqiqada ${m.shotsPerMinute.toFixed(0)} kesish`,
    `- dominant ranglar: ${m.dominantColors.join(", ")}`,
    r.semantic ? `- Gemini tahlili: ${JSON.stringify(r.semantic).slice(0, 4000)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function assetsBlock(assets: Asset[]) {
  const usable = assets.filter((a) => a.kind === "video" || a.kind === "image");
  if (!usable.length) return "Foydalanuvchi media fayllari: yo'q (faqat motion grafika ishlat).";
  return (
    "Ishlatish mumkin bo'lgan media (src maydoniga AYNAN shu path ni yoz):\n" +
    usable
      .map((a) => `- ${a.path} — ${a.kind}${a.durationSec ? `, ${a.durationSec.toFixed(1)}s` : ""}, manba: ${a.source}${a.prompt ? `, prompt: ${a.prompt.slice(0, 120)}` : ""}`)
      .join("\n")
  );
}

export const SCRIPT_SYSTEM = `Sen CONTENT FACTORY'ning Creative Director'isan (ssenariynavis).
Qisqa vertikal video uchun ssenariy yozasan: kuchli hook, aniq konsepsiya, sahnalar (diktor matni + vizual tavsif + ekrandagi qisqa matn), CTA.
Qoidalar:
- Til: o'zbek (lotin), sodda va jonli. Diktor matni og'zaki nutqqa mos bo'lsin.
- Brend haqida faqat berilgan tasdiqlangan faktlarni ishlat. Raqam, telefon, sana, yutuqni o'ylab topma.
- Tibbiy yoki yangilik mavzusida tekshirilmagan da'vo qilma; noaniq joyni umumiy qilib yoz.
- Sahna diktor matnlari jami taxminan maqsadli davomiylikka mos bo'lsin (≈2.3 so'z/sekund).`;

export const SCRIPT_SCHEMA = {
  name: "script",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["hook", "concept", "scenes", "cta"],
    properties: {
      hook: { type: "string" },
      concept: { type: "string" },
      cta: { type: "string" },
      scenes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "voice", "visual", "onScreenText", "durationHint"],
          properties: {
            id: { type: "string" },
            voice: { type: "string" },
            visual: { type: "string" },
            onScreenText: { type: "string" },
            durationHint: { type: "number" },
          },
        },
      },
    },
  },
};

export function scriptInput(p: Project, brand?: Brand | null, ref?: ReferenceAnalysis) {
  return [
    `Loyiha: ${p.title}`,
    `Format: ${p.format}, rejim: ${p.mode}, kategoriya: ${p.category}, maqsadli davomiylik: ${p.targetSeconds}s`,
    `Brif:\n${p.brief}`,
    brandBlock(brand),
    referenceBlock(ref),
    "JSON qaytar: hook, concept, cta, scenes[{id (kichik harf, a-z0-9-), voice, visual, onScreenText, durationHint}].",
  ].join("\n\n");
}

export function timelineSystem() {
  return `Sen CONTENT FACTORY'ning Technical Director'isan (montaj rejissyori).
Vazifang: ssenariy asosida render dvigateli uchun Timeline JSON yozish. Dvigatel FAQAT quyidagi zod sxemasini qabul qiladi (strict — noma'lum kalit xato):

<schema>
${timelineSpec()}
</schema>

Ishlaydigan namuna (uslubni emas, sintaksisni o'rgan; har videoda boshqacha kompozitsiya qil):
<example>
${timelineExample()}
</example>

Qat'iy qoidalar:
- Faqat bitta JSON obyekt qaytar, boshqa matn yo'q.
- Kanvas: 9:16 = 1080×1920, 1:1 = 1080×1080, 16:9 = 1920×1080. Matnlar xavfsiz hududda (chetlardan ≥ 70px). Subtitr bloki captions.y atrofida — u yerga boshqa matn qo'yma.
- Har sahnada scene.voice = ssenariydagi diktor matni (so'zma-so'z). Subtitr shundan avtomatik yasaladi.
- Ekrandagi matnlar qisqa (1–5 so'z), katta, o'qiladigan.
- Ranglar brenddan. Brend haqida faqat tasdiqlangan faktlar; telefon faqat berilganlaridan.
- Media src faqat berilgan ro'yxatdagi path. Ro'yxat bo'sh bo'lsa image/video qatlam ishlatma.
- Har sahna kompozitsiyasi kontentga mos va boshqalaridan farqli bo'lsin — bitta shablonni takrorlama.`;
}

export function timelineInput(p: Project, script: Script, brand: Brand | null | undefined, assets: Asset[]) {
  return [
    `Loyiha: ${p.title} | format ${p.format} | rejim ${p.mode} | kategoriya ${p.category}`,
    MODE_RULES[p.mode],
    brandBlock(brand),
    referenceBlock(p.referenceAnalysis),
    assetsBlock(assets),
    `Ssenariy:\n${JSON.stringify(script, null, 2)}`,
    `meta.title = "${p.title.replace(/"/g, "'")}", meta.format = "${p.format}"${p.brandId ? `, meta.brand = "${p.brandId}"` : ""}.`,
    brand
      ? `voice.engine = "${brand.voice.engine}"${brand.voice.voiceId ? `, voice.voiceId = "${brand.voice.voiceId}"` : ""}, voice.speed = ${brand.voice.speed}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const EDIT_SYSTEM = () => `Sen CONTENT FACTORY montaj muharririsan. Foydalanuvchi mavjud Timeline JSON'ga matnli buyruq beradi.
Buyruqni bajar va TO'LIQ yangilangan Timeline JSON qaytar (faqat JSON). O'zgartirish so'ralmagan joylarni o'zgartirma.
Sxema:
<schema>
${timelineSpec()}
</schema>`;
