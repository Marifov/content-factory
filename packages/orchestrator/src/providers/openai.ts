import { config, NotConfiguredError } from "../config";
import { httpJson } from "./http";

const auth = () => {
  const key = config.openai.key();
  if (!key) throw new NotConfiguredError("ChatGPT (OpenAI)", ["OPENAI_API_KEY"]);
  return { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
};

interface ResponsesOutput {
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  output_text?: string;
}

/** ChatGPT — Responses API (POST /v1/responses), optional strict JSON schema output. */
export async function chatgpt(opts: {
  instructions: string;
  input: string;
  schema?: { name: string; schema: Record<string, unknown> };
}) {
  const body: Record<string, unknown> = {
    model: config.openai.model(),
    instructions: opts.instructions,
    input: opts.input,
  };
  if (opts.schema) {
    body.text = { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } };
  }
  const data = await httpJson<ResponsesOutput>("ChatGPT", `${config.openai.baseUrl()}/v1/responses`, {
    method: "POST",
    headers: auth(),
    body: JSON.stringify(body),
    timeoutMs: 300_000,
  });
  const text =
    data.output_text ??
    (data.output ?? [])
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text ?? "")
      .join("");
  if (!text) throw new Error("ChatGPT bo'sh javob qaytardi");
  return text;
}

/** Image generation (POST /v1/images/generations) → PNG bytes. */
export async function openaiImage(opts: { prompt: string; size?: "1024x1024" | "1024x1536" | "1536x1024" }) {
  const data = await httpJson<{ data: { b64_json?: string; url?: string }[] }>(
    "OpenAI Images",
    `${config.openai.baseUrl()}/v1/images/generations`,
    {
      method: "POST",
      headers: auth(),
      body: JSON.stringify({ model: config.openai.imageModel(), prompt: opts.prompt, size: opts.size ?? "1024x1536", n: 1 }),
      timeoutMs: 300_000,
    },
  );
  const first = data.data?.[0];
  if (first?.b64_json) return Buffer.from(first.b64_json, "base64");
  if (first?.url) {
    const r = await fetch(first.url);
    return Buffer.from(await r.arrayBuffer());
  }
  throw new Error("OpenAI rasm qaytarmadi");
}
