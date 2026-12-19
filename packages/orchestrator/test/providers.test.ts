/**
 * Provider adapters against a local mock server that implements the documented
 * request/response shapes. This proves our requests are well-formed and our
 * parsing is right; it does NOT prove the live services accept them — that
 * needs real keys (see docs/api-keys.md).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.CF_DATA_DIR = mkdtempSync(join(tmpdir(), "cf-orch-"));

const seen: { path: string; headers: IncomingMessage["headers"]; body: any }[] = [];
let claudeCalls = 0;
let veoPolls = 0;
let server: Server;
let base = "";

const VALID_TIMELINE = {
  version: 1,
  meta: { title: "AI test", format: "9:16" },
  scenes: [{ id: "hook", voice: "Salom dunyo.", layers: [{ id: "t", type: "text", text: "SALOM" }] }],
};

before(async () => {
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const raw = Buffer.concat(chunks);
    let body: any = null;
    try { body = JSON.parse(raw.toString()); } catch { body = raw.length; }
    seen.push({ path: req.url!, headers: req.headers, body });
    const json = (o: unknown, extra: Record<string, string> = {}) => {
      res.writeHead(200, { "content-type": "application/json", ...extra });
      res.end(JSON.stringify(o));
    };
    const url = req.url!;
    if (url === "/v1/messages") {
      claudeCalls++;
      // first answer is invalid (unknown key) to exercise the repair loop
      const t = claudeCalls === 1 ? { ...VALID_TIMELINE, hack: "x" } : VALID_TIMELINE;
      return json({ content: [{ type: "text", text: "```json\n" + JSON.stringify(t) + "\n```" }], stop_reason: "end_turn" });
    }
    if (url === "/v1/responses") {
      return json({
        output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({
          hook: "Bitta savol", concept: "c", cta: "Obuna bo'ling",
          scenes: [{ id: "Hook 1!", voice: "Salom dunyo.", visual: "v", onScreenText: "SALOM", durationHint: 3 }],
        }) }] }],
      });
    }
    if (url === "/v1/images/generations") return json({ data: [{ b64_json: Buffer.from("PNGDATA").toString("base64") }] });
    if (url.startsWith("/upload/v1beta/files") ) {
      if (req.headers["x-goog-upload-command"] === "start")
        return json({}, { "x-goog-upload-url": `${base}/upload-session/1` });
    }
    if (url === "/upload-session/1") return json({ file: { uri: "gs://f/1", name: "files/abc", mimeType: "video/mp4", state: "PROCESSING" } });
    if (url === "/v1beta/files/abc") return json({ uri: "gs://f/1", name: "files/abc", mimeType: "video/mp4", state: "ACTIVE" });
    if (url.includes(":generateContent")) return json({ candidates: [{ content: { parts: [{ text: '{"rhythm":"tez"}' }] } }] });
    if (url.includes(":predictLongRunning")) return json({ name: "models/veo/operations/op1" });
    if (url === "/v1beta/models/veo/operations/op1") {
      veoPolls++;
      return json(veoPolls < 2 ? { done: false } : { done: true, response: { generateVideoResponse: { generatedSamples: [{ video: { uri: `${base}/video.mp4` } }] } } });
    }
    if (url === "/video.mp4") { res.writeHead(200, { "content-type": "video/mp4" }); return res.end("MP4BYTES"); }
    if (url === "/tts") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ audio_base64: Buffer.from("WAV").toString("base64") })); }
    res.writeHead(404); res.end("nope");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
  Object.assign(process.env, {
    ANTHROPIC_API_KEY: "test-a", ANTHROPIC_BASE_URL: base,
    OPENAI_API_KEY: "test-o", OPENAI_BASE_URL: base,
    GEMINI_API_KEY: "test-g", GEMINI_BASE_URL: base,
  });
});
after(() => server.close());

const { writeScript, buildTimeline, providerStatus, openaiImage, veoStart, veoWait, analyzeReference, NotConfiguredError } =
  await import("../src/index.ts");

const project: any = {
  id: "p1", title: "Test loyiha", format: "9:16", mode: "PRO", category: "general",
  brief: "Sinov", targetSeconds: 20, status: "draft", approval: { required: false, approved: false },
};

test("status reports configured providers from env", () => {
  const st = providerStatus();
  assert.ok(st.find((s) => s.id === "anthropic")!.configured);
  assert.ok(!st.find((s) => s.id === "voicelab")!.configured);
});

test("ChatGPT script: Responses API with strict JSON schema; ids sanitised", async () => {
  const s = await writeScript(project, null);
  assert.equal(s.hook, "Bitta savol");
  assert.equal(s.scenes[0]!.id, "hook-1-");
  const call = seen.find((c) => c.path === "/v1/responses")!;
  assert.equal(call.headers.authorization, "Bearer test-o");
  assert.equal(call.body.text.format.type, "json_schema");
  assert.equal(call.body.text.format.strict, true);
});

test("Claude timeline: invalid JSON is rejected and repaired with the validation errors", async () => {
  const script = await writeScript(project, null);
  const r = await buildTimeline(project, script, null, []);
  assert.equal(r.attempts, 2);
  assert.deepEqual(r.timeline, VALID_TIMELINE);
  const calls = seen.filter((c) => c.path === "/v1/messages");
  assert.equal(calls[0]!.headers["x-api-key"], "test-a");
  assert.equal(calls[0]!.headers["anthropic-version"], "2023-06-01");
  const repair = calls[1]!.body.messages.at(-1).content as string;
  assert.match(repair, /hack|Unrecognized/i);
});

test("OpenAI image returns decoded bytes", async () => {
  assert.equal((await openaiImage({ prompt: "x" })).toString(), "PNGDATA");
});

test("Veo: predictLongRunning → poll → download", async () => {
  const op = await veoStart({ prompt: "sunset", aspectRatio: "9:16" });
  assert.equal(op, "models/veo/operations/op1");
  const start = seen.find((c) => c.path.includes(":predictLongRunning"))!;
  assert.equal(start.body.parameters.aspectRatio, "9:16");
  assert.equal(start.headers["x-goog-api-key"], "test-g");
  const bytes = await veoWait(op);
  assert.equal(bytes.toString(), "MP4BYTES");
});

test("reference: measured locally + Gemini semantic via Files upload", async () => {
  const { run, FFMPEG } = await import("@content-factory/render-core");
  const dir = mkdtempSync(join(tmpdir(), "cf-ref-"));
  const f = join(dir, "ref.mp4");
  // two hard cuts: black → white → blue
  await run(FFMPEG, ["-y", "-v", "error",
    "-f", "lavfi", "-i", "color=c=black:s=320x568:d=1.5:r=25",
    "-f", "lavfi", "-i", "color=c=white:s=320x568:d=1.5:r=25",
    "-f", "lavfi", "-i", "color=c=blue:s=320x568:d=1.5:r=25",
    "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0", "-pix_fmt", "yuv420p", f]);
  const r = await analyzeReference(f, "video/mp4");
  assert.equal(r.measured.cuts.length, 2);
  assert.ok(Math.abs(r.measured.avgShotSec - 1.5) < 0.1);
  assert.equal(r.measured.dominantColors.length, 5);
  assert.deepEqual(r.semantic, { rhythm: "tez" });
});

test("missing keys give a clear NotConfiguredError, never a fake result", async () => {
  const saved = { a: process.env.ANTHROPIC_API_KEY, o: process.env.OPENAI_API_KEY };
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  await assert.rejects(writeScript(project, null), NotConfiguredError);
  process.env.ANTHROPIC_API_KEY = saved.a;
  process.env.OPENAI_API_KEY = saved.o;
});

test("VoiceLab adapter: request + JSON base64 response", async () => {
  process.env.VOICELAB_TTS_URL = `${base}/tts`;
  process.env.VOICELAB_API_KEY = "vk";
  const { buildRequest, readAudio } = await import("../../render-core/src/audio/voicelab.ts");
  const { url, init } = buildRequest("Salom", "v1", "uz");
  assert.equal((init.headers as any).Authorization, "Bearer vk");
  assert.deepEqual(JSON.parse(init.body as string), { text: "Salom", voice_id: "v1", language: "uz" });
  const res = await fetch(url, init);
  assert.equal((await readAudio(res)).toString(), "WAV");
});
