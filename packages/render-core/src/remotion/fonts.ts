import { continueRender, delayRender, staticFile } from "remotion";

/**
 * Fonts are bundled with the engine (public/fonts, OFL licensed) so a render is
 * identical on any machine / Docker worker regardless of installed system fonts.
 */
const FACES: { family: string; file: string; weight: string }[] = [
  { family: "Inter Display", file: "InterDisplay-Regular.otf", weight: "400" },
  { family: "Inter Display", file: "InterDisplay-Medium.otf", weight: "500" },
  { family: "Inter Display", file: "InterDisplay-SemiBold.otf", weight: "600" },
  { family: "Inter Display", file: "InterDisplay-Bold.otf", weight: "700" },
  { family: "Inter Display", file: "InterDisplay-ExtraBold.otf", weight: "800" },
  { family: "Inter Display", file: "InterDisplay-Black.otf", weight: "900" },
  { family: "Montserrat", file: "Montserrat-Variable.ttf", weight: "100 900" },
];

let loaded = false;

export function loadFonts() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const handle = delayRender("Loading bundled fonts");
  Promise.all(
    FACES.map(async (f) => {
      const face = new FontFace(f.family, `url(${staticFile(`fonts/${f.file}`)})`, { weight: f.weight });
      await face.load();
      document.fonts.add(face);
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error("Font load failed", err);
      // fail loudly: a render with fallback fonts is not acceptable output
      throw err;
    });
}
