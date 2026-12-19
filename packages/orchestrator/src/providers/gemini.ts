import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { config, NotConfiguredError, ProviderError } from "../config";
import { httpJson, httpRaw, sleep } from "./http";

const key = () => {
  const k = config.gemini.key();
  if (!k) throw new NotConfiguredError("Gemini", ["GEMINI_API_KEY"]);
  return k;
};

export type GeminiPart = { text: string } | { file_data: { mime_type: string; file_uri: string } };

/** generateContent; with json=true asks for application/json output. */
export async function gemini(opts: { parts: GeminiPart[]; system?: string; json?: boolean; model?: string }) {
  const model = opts.model ?? config.gemini.model();
  const body: Record<string, unknown> = { contents: [{ role: "user", parts: opts.parts }] };
  if (opts.system) body.system_instruction = { parts: [{ text: opts.system }] };
  if (opts.json) body.generationConfig = { responseMimeType: "application/json" };
  const data = await httpJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(
    "Gemini",
    `${config.gemini.baseUrl()}/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "x-goog-api-key": key(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      timeoutMs: 600_000,
    },
  );
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error("Gemini bo'sh javob qaytardi");
  return text;
}

/** Files API resumable upload; waits until the file is ACTIVE (videos are processed server-side). */
export async function geminiUpload(path: string, mime: string): Promise<{ uri: string; mimeType: string; name: string }> {
  const size = statSync(path).size;
  const start = await httpRaw("Gemini Files", `${config.gemini.baseUrl()}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": key(),
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(size),
      "X-Goog-Upload-Header-Content-Type": mime,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: basename(path) } }),
  });
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!uploadUrl) throw new ProviderError("Gemini Files", start.status, "upload URL qaytmadi");
  const done = await httpJson<{ file: { uri: string; name: string; mimeType: string; state?: string } }>(
    "Gemini Files",
    uploadUrl,
    {
      method: "POST",
      headers: {
        "Content-Length": String(size),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
      },
      body: readFileSync(path),
      timeoutMs: 600_000,
      retries: 0,
    },
  );
  let file = done.file;
  for (let i = 0; i < 120 && file.state && file.state !== "ACTIVE"; i++) {
    if (file.state === "FAILED") throw new Error("Gemini faylni qayta ishlay olmadi");
    await sleep(2500);
    file = await httpJson("Gemini Files", `${config.gemini.baseUrl()}/v1beta/${file.name}`, {
      headers: { "x-goog-api-key": key() },
    });
  }
  return { uri: file.uri, mimeType: file.mimeType ?? mime, name: file.name };
}
