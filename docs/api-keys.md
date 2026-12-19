# API kalitlari: nima qayerga ulanadi va nima tekshirilgan

Barcha tashqi xizmatlar faqat `.env` orqali ulanadi (`.env.example` dan nusxa oling).
Kalit bo'lmasa — tugma o'chiq va sababi yozilgan; job yaratilsa ham aniq `... sozlanmagan` xatosi bilan tugaydi. Soxta natija hech qayerda yo'q.

| Xizmat | O'zgaruvchilar | Platformadagi vazifasi | Kod | Tekshiruv holati |
|---|---|---|---|---|
| Claude | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Timeline JSON (validatsiya + 3 martagacha avtomatik tuzatish), AI tahrir buyruqlari, AI Assistant, Flow prompt paketi | `packages/orchestrator/src/providers/anthropic.ts` | Mock serverda: so'rov formati va tuzatish sikli ✔. Jonli kalit bilan hali sinalmagan |
| ChatGPT | `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_IMAGE_MODEL` | Ssenariy (Responses API, strict JSON schema), rasm generatsiyasi | `.../providers/openai.ts` | Mock ✔. Jonli — sinalmagan |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | Referens videoning semantik tahlili (Files API + generateContent), transkripsiya | `.../providers/gemini.ts`, `.../reference.ts` | Mock ✔ (yuklash → ACTIVE → tahlil). Jonli — sinalmagan |
| Veo | `GEMINI_API_KEY`, `VEO_MODEL` | AI Video Studio avtomatik rejimi: text→video, rasm→video | `.../providers/veo.ts` | Mock ✔ (predictLongRunning → poll → yuklab olish). Jonli — sinalmagan, pullik |
| Google Flow | — | Ommaviy API yo'q → **Flow Assisted**: prompt paketi → Flow'da generatsiya → natijani yuklash (yangi asset) | `apps/web/components/Studio.tsx` | To'liq ishlaydi (API'siz) |
| VoiceLab | `VOICELAB_TTS_URL`, `VOICELAB_API_KEY`, `VOICELAB_VOICE_ID`, `VOICELAB_AUTH_HEADER` | Production diktor (render va Voice Studio) | `packages/render-core/src/audio/voicelab.ts` | Mock ✔. **So'rov formati taxminiy** — VoiceLab hujjatiga qarab `buildRequest`/`readAudio` ni moslang |
| Telegram | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USERS`, `TELEGRAM_PUBLISH_CHAT_ID` | Bot (brif/shablon → video), kanalga e'lon | `apps/bot`, `.../orchestrator/src/telegram.ts` | Mantiq testlari ✔. Jonli token bilan sinalmagan |
| Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Ma'lumotlar bazasi (o'rnatilmasa lokal fayllar) | `packages/store/src/store.ts`, `supabase/migrations/0001_init.sql` | Jonli loyiha bilan sinalmagan |
| Cloudflare R2 | `R2_*` | Media zaxira nusxasi (har yangi asset yuklanadi) | `packages/store/src/files.ts` | Jonli bucket bilan sinalmagan |

## Kalit qo'yilgandan keyin birinchi tekshiruv

1. `npm run start:web`, `npm run worker` ni qayta ishga tushiring → **Settings** da holat "ulangan".
2. Yangi loyiha → brif → **Ssenariy + montaj yaratish**. Joblar panelida log: ssenariy manbasi, timeline urinishlari soni.
3. Xato bo'lsa job logida provayderning o'z javobi (status + matn) ko'rinadi — model nomi noto'g'ri bo'lsa, `.env` da `*_MODEL` ni o'zgartiring.

## Xavfsizlik

- Kalitlar faqat server tomonida (web API, worker, bot). Brauzerga yuborilmaydi, UI'da ko'rsatilmaydi.
- Bot faqat `TELEGRAM_ALLOWED_USERS` ro'yxatidagilarga javob beradi (API pullari va brend nomidan kontent).
- Web panel `CF_ADMIN_PASSWORD` bilan yopiladi.
- AI faqat JSON beradi; render dvigateli faqat sxemadan o'tgan JSON'ni bajaradi.
