#!/usr/bin/env -S npx tsx
/**
 * cf — CONTENT FACTORY render CLI (M0)
 *
 *   cf validate <timeline.json>
 *   cf render   <timeline.json> -o out.mp4 [--assets dir] [--scene id] [--concurrency n] [--no-qc]
 *   cf stills   <timeline.json> -o dir [--frames 0,45,90] [--assets dir]
 *   cf qc       <video.mp4> [--timeline resolved.json]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { validateTimeline, TimelineValidationError, type ResolvedTimeline } from "@content-factory/schema";
import { renderStills, renderTimeline } from "../pipeline/render";
import { formatQc, runQc } from "../pipeline/qc";
import { checkEspeak } from "../audio/voice";

const log = (m: string) => process.stderr.write(`[cf] ${m}\n`);

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(resolve(path), "utf8"));
  } catch (e) {
    throw new Error(`JSON o'qib bo'lmadi (${path}): ${(e as Error).message}`);
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      output: { type: "string", short: "o" },
      assets: { type: "string" },
      scene: { type: "string" },
      frames: { type: "string" },
      timeline: { type: "string" },
      concurrency: { type: "string" },
      crf: { type: "string" },
      "no-qc": { type: "boolean" },
      "work-dir": { type: "string" },
    },
  });
  const file = positionals[0];

  switch (cmd) {
    case "validate": {
      if (!file) throw new Error("fayl ko'rsatilmagan");
      const t = validateTimeline(readJson(file));
      console.log(`✔ yaroqli: "${t.meta.title}" — ${t.scenes.length} sahna, format ${t.meta.format} @ ${t.meta.fps}fps`);
      return;
    }
    case "render": {
      if (!file || !values.output) throw new Error("foydalanish: cf render <timeline.json> -o out.mp4");
      const input = readJson(file);
      validateTimeline(input); // fail fast before any work
      const tlIn = input as { voice?: { engine?: string } };
      if ((tlIn.voice?.engine ?? "espeak-ng") === "espeak-ng" && !(await checkEspeak())) {
        throw new Error("espeak-ng topilmadi. O'rnating (apt install espeak-ng) yoki voice.engine = \"none\" qiling.");
      }
      const res = await renderTimeline(input, {
        output: values.output,
        assetsDir: values.assets,
        scene: values.scene,
        workDir: values["work-dir"],
        concurrency: values.concurrency ? Number(values.concurrency) : undefined,
        crf: values.crf ? Number(values.crf) : undefined,
        log,
      });
      const tl = res.prepared.resolved;
      const resolvedPath = res.output.replace(/\.mp4$/i, "") + ".resolved.json";
      writeFileSync(resolvedPath, JSON.stringify(tl, null, 2));
      log(
        `tayyor: ${res.output} — ${res.seconds.toFixed(2)}s, ${tl.width}x${tl.height}@${tl.meta.fps}, ` +
          `render ${(res.renderMs / 1000).toFixed(1)}s`,
      );
      for (const [scene, timing] of Object.entries(res.prepared.voiceTiming)) {
        if (timing !== "segment-aligned") log(`eslatma: ${scene} subtitr vaqtlari taxminiy (${timing})`);
      }
      if (!values["no-qc"]) {
        const report = await runQc(res.output, tl, { fullVideo: !values.scene });
        report.checks.push(...res.consistency);
        report.passed = report.checks.every((c) => c.ok);
        writeFileSync(res.output.replace(/\.mp4$/i, "") + ".qc.json", JSON.stringify(report, null, 2));
        console.log(formatQc(report));
        if (!report.passed) process.exitCode = 2;
      }
      return;
    }
    case "stills": {
      if (!file || !values.output) throw new Error("foydalanish: cf stills <timeline.json> -o dir [--frames 0,30]");
      const frames = values.frames ? values.frames.split(",").map((x) => parseInt(x, 10)) : "scene-mids";
      const files = await renderStills(readJson(file), { outDir: values.output, frames, assetsDir: values.assets, log });
      files.forEach((f) => console.log(f));
      return;
    }
    case "qc": {
      if (!file) throw new Error("foydalanish: cf qc <video.mp4> [--timeline x.resolved.json]");
      const tl = values.timeline ? (readJson(values.timeline) as ResolvedTimeline) : undefined;
      const report = await runQc(resolve(file), tl);
      console.log(formatQc(report));
      if (!report.passed) process.exitCode = 2;
      return;
    }
    default:
      console.log("buyruqlar: validate | render | stills | qc");
      process.exitCode = cmd ? 1 : 0;
  }
}

main().catch((e) => {
  if (e instanceof TimelineValidationError) console.error(e.message);
  else console.error(`✘ ${(e as Error).message}`);
  process.exit(1);
});
