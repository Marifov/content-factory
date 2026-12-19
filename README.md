# CONTENT FACTORY

AI media ishlab chiqarish platformasi: brif → ssenariy (ChatGPT) → montaj rejasi (Claude, validatsiyalangan JSON)
→ render (Remotion + FFmpeg) → sifat nazorati → inson tasdig'i → e'lon. Web panel, ishlab chiqarish navbati va Telegram bot bilan.

## Holat (bosqichlar bo'yicha, ochiq)

| Bosqich | Holat | Izoh |
|---|---|---|
| **M0** Render Core | ✅ tayyor | Haqiqiy 1080×1920 MP4, kinetik tipografiya, subtitr, diktor, musiqa, ducking, mastering, QC. Testlar bilan |
| **M1** AI Orchestrator | ✅ kod tayyor · ⏳ jonli kalit bilan sinalmagan | Claude / ChatGPT / Gemini / VoiceLab adapterlari; mock API testlari o'tadi. Kalit qo'yilgach birinchi jonli sinov kerak |
| **M1.5** AI Video Studio | ✅ Flow Assisted ishlaydi · ⏳ Veo jonli sinalmagan | Veo (Gemini API) avtomatik rejim, OpenAI rasm, Flow uchun prompt paketi + natijani yuklash. Har generatsiya — yangi asset |
| **M1.6** Advanced Motion | 🟡 qisman | Bor: ko'p qatlamli kompozitsiya, keyframe + spring, 9 ta preset, kinetik matn, glow, zarrachalar, transitionlar, look (kontrast/vinyetka/grain), sahna bo'yicha re-render. **Yo'q:** SAM 2 segmentatsiya (inson orqasiga matn), object tracking, 3D (R3F), motion blur, speed ramp, LUT grading |
| **M2** Web platforma + bot | ✅ tayyor (lokal) | 13 sahifa + login, mobilga mos; navbat/worker; Telegram bot. Supabase va R2 adapterlari yozilgan, jonli sinalmagan |
| **M3** Production sinov | ⏳ sizning materiallaringiz kerak | Brend profillari (logotip, faktlar, telefonlar) va real media bilan |

API kalitlari va har birining tekshiruv holati: **[docs/api-keys.md](docs/api-keys.md)**.

## Tez boshlash (bitta server)

Talablar: Node 20+, ffmpeg, espeak-ng, Chrome (yoki Remotion o'zi yuklab oladi).

```bash
npm install
cp .env.example .env        # kalitlarni shu yerga yozing (bo'sh qolsa ham platforma ishlaydi)
npm run seed                # 8 brend profili + ichki shablon
npm run build:web
npm run start:web           # http://localhost:3000
npm run worker              # alohida terminalda: render / AI / ovoz navbati
npm run bot                 # ixtiyoriy: Telegram bot (TELEGRAM_BOT_TOKEN kerak)
```

Docker: `docker compose up -d --build` (bot bilan: `docker compose --profile bot up -d`). Dockerfile hali CI'da build qilinmagan.

> **Deploy eslatmasi.** Render va worker uchun Chrome + ffmpeg + doimiy disk kerak, shuning uchun to'liq tizim VPS/Docker'da ishlaydi.
> Faqat web panelni Vercel'ga chiqarish hozircha qo'llab-quvvatlanmaydi: media fayllar worker diskida turadi (R2 — hozircha faqat zaxira nusxa).

### API kalitlarisiz nima ishlaydi

Shablondan loyiha, Video Editor (ko'p qatlamli timeline, inspektor, jonli preview), Motion Studio, JSON tahrir + validatsiya,
render + QC + mastering, oflayn diktor (espeak-ng, robotik), Media Library, Brand Memory, Template Library, navbat, analitika,
referens videoni o'lchash (kesishlar, ritm, ranglar, loudness), Flow Assisted yuklash, inson tasdig'i oqimi.

### Kalit bilan qo'shiladi

Brifdan avtomatik ssenariy + montaj, matnli buyruq bilan AI tahrir, AI Assistant, Gemini semantik tahlili,
Veo video, AI rasm, VoiceLab diktor, Telegram e'lon va bot orqali brif.

## Arxitektura

```
apps/
  web/            Next.js 14 panel + API (13 sahifa, login, /api/*)
  worker/         ishlab chiqarish navbati: render, ai-generate, ai-edit, veo, openai-image, tts, reference, publish
  bot/            Telegram bot (grammy): /yangi, /shablonlar, /holat
packages/
  schema/         Timeline JSON kontrakti (zod, strict) — AI ↔ dvigatel
  render-core/    Remotion kompozitsiya, audio (espeak/VoiceLab, sintez), prepare → render → master → QC, CLI
  orchestrator/   AI provayderlar, promptlar, validatsiya-tuzatish sikli, referens tahlil, Telegram API
  store/          ma'lumotlar (lokal fayl yoki Supabase), media fayllar (+ R2 zaxira), seed
supabase/migrations/   Supabase sxemasi
docs/                  timeline-format.md, api-keys.md
```

**Xavfsizlik qoidalari kodda:** AI faqat JSON beradi va u sxemadan o'tmasa render qilinmaydi; media yo'llari sandbox ichida;
original fayllar o'zgarmaydi; tibbiy/yangilik kontenti tasdiqsiz e'lon qilinmaydi (API va worker ikkalasida tekshiriladi);
timeline o'zgarsa tasdiq bekor bo'ladi; bot faqat ruxsat berilgan ID'larga ishlaydi.

## Testlar

```bash
npm test               # sxema, render-core unit, store, orchestrator (mock API), ~15 s
npm run test:render    # to'liq render + piksel va QC tekshiruvi, ~40 s
npm test -w @content-factory/bot
```

## Render Core CLI

```bash
cd packages/render-core
npx tsx src/cli/cf.ts validate ../../examples/m0-demo.json
npx tsx src/cli/cf.ts render   ../../examples/m0-demo.json -o ../../out/demo.mp4 [--scene id] [--assets dir]
npx tsx src/cli/cf.ts stills   ../../examples/m0-demo.json -o ../../out/stills
npx tsx src/cli/cf.ts qc       ../../out/demo.mp4 --timeline ../../out/demo.resolved.json
```

QC: format, fps, davomiylik, audio/video uzunligi mosligi, loudness (-14 LUFS), true peak, qora kadr, diktor eshitilishi,
subtitr vaqtlari, **render consistency** (videodagi kadrlar mustaqil etalon kadrlar bilan SSIM bo'yicha).

## Ma'lum cheklovlar

- espeak-ng diktori robotik — production uchun VoiceLab.
- Subtitr so'z vaqtlari: iboralar audiodan o'lchanadi, ibora ichida bo'g'in bo'yicha taqsimlanadi.
- Parallel render (`concurrency > 1`) tizim Chrome'ida kadrlarni buzgani o'lchangan → standart 1. Tezlik ~3 kadr/s (2 yadro).
- `--scene` re-render alohida fayl beradi; master videoga avtomatik ulash (splice) hali yo'q.
- Ishlayotgan jobni to'xtatib bo'lmaydi (faqat navbatdagisini).
- Analitika — faqat platforma ichidagi ishlab chiqarish ko'rsatkichlari; ijtimoiy tarmoq statistikasi ulanmagan.
