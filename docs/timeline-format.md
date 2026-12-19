# Timeline JSON — AI ↔ Render Core kontrakti (v1)

AI agentlar (Claude, ChatGPT, Gemini) render dvigateliga **faqat** shu formatdagi JSON beradi.
Manba: [`packages/schema/src/index.ts`](../packages/schema/src/index.ts).

## Xavfsizlik qoidalari

- Har bir obyekt `strict`: noma'lum kalit → rad etiladi (`onRender`, `script` va h.k. o'tmaydi).
- Qatlam turlari yopiq ro'yxat: `text`, `shape`, `image`, `video`, `counter`, `particles`. HTML yoki kod qatlami yo'q.
- Media yo'llari faqat nisbiy (`clips/a.mp4`); `..`, `/abs`, `https://`, `file://` rad etiladi.
  Render vaqtida simlink orqali papkadan chiqish ham bloklanadi.
- Original fayllar hech qachon o'zgartirilmaydi: render ularning nusxasi bilan ishlaydi.
- Validatsiya xatolari aniq yo'l bilan qaytadi (`scenes.0.layers.2.color: rang #RRGGBB…`) — AI o'zi tuzatishi uchun.

## Tuzilma

```jsonc
{
  "version": 1,
  "meta":   { "title": "…", "format": "9:16" | "1:1" | "16:9", "fps": 24|25|30|60, "brand": "ubs-news" },
  "style":  { "font": "Inter Display"|"Montserrat", "textColor", "primary", "accent",
              "look": { "contrast", "saturation", "brightness", "vignette", "grain" } },
  "music":  { "preset": "pulse"|"ambient"|"none", "bpm", "volume", "duckTo" },
  "voice":  { "engine": "espeak-ng"|"none", "language": "uz"|"ru"|"en", "speed", "pitch", "volume" },
  "captions": { "enabled", "maxWordsPerPage", "y", "size", "activeColor", "uppercase" },
  "scenes": [ Scene, … ]
}
```

### Scene

| maydon | ma'nosi |
|---|---|
| `id` | noyob id (qayta render uchun ham ishlatiladi: `--scene id`) |
| `voice` | diktor matni; ovoz + subtitr shundan yasaladi |
| `duration` | sekund. Berilmasa: `voiceDelay + ovoz + padding` |
| `transition` | oldingi sahnadan o'tish: `fade` `slide` `wipe` `zoom`, `direction`, `duration` |
| `background` | `solid` / `linear` / `radial`, 1–5 rang, sekin `drift` |
| `sfx` | `whoosh` `impact` `riser` `click`, sahna ichidagi vaqt bilan |
| `layers` | qatlamlar; massiv tartibi = qavat tartibi (oxirgisi ustda) |

### Har bir qatlamda umumiy maydonlar

`id, start, duration, x, y, anchor, opacity, scale, rotate, glow, enter, exit, tracks`

- **enter / exit** — preset harakat: `fade slideUp slideDown slideLeft slideRight pop blurIn zoomIn maskUp`,
  `delay`, `duration`, ixtiyoriy `spring: {damping, stiffness, mass}` (fizik prujina).
- **tracks** — keyframe animatsiya: `prop` ∈ `x y scale rotate opacity blur progress glow`,
  `keyframes: [{t, v, ease}]`, `ease` ∈ `linear easeIn easeOut easeInOut backOut expoOut`.

### Qatlam turlari

| tur | asosiy maydonlar |
|---|---|
| `text` | `text, font, size, weight, color, align, maxWidth, highlightWords, background(pill)`, **`kinetic`**: `{mode: words|chars|lines, preset, stagger, duration, spring}` |
| `shape` | `shape: rect|circle|ring|line, width, height, radius, fill | gradient, stroke, strokeWidth, progress` (ring/line chizilishi) |
| `image` | `src, width, height, fit, radius, kenBurns {from, to}` |
| `video` | `src, width, height, fit, trimStart, volume, muted` |
| `counter` | `from, to, countDuration, decimals, prefix, suffix` |
| `particles` | `count, color, minSize, maxSize, speed, seed` (deterministik) |

To'liq ishlaydigan misol: [`examples/m0-demo.json`](../examples/m0-demo.json).
