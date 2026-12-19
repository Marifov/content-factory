import { config, NotConfiguredError } from "../config";
import { httpJson } from "./http";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Claude — Messages API (POST /v1/messages). */
export async function claude(opts: { system: string; messages: ChatTurn[]; maxTokens?: number; temperature?: number }) {
  const key = config.anthropic.key();
  if (!key) throw new NotConfiguredError("Claude", ["ANTHROPIC_API_KEY"]);
  const data = await httpJson<{ content: { type: string; text?: string }[]; stop_reason?: string }>(
    "Claude",
    `${config.anthropic.baseUrl()}/v1/messages`,
    {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: config.anthropic.model(),
        max_tokens: opts.maxTokens ?? 16000,
        temperature: opts.temperature,
        system: opts.system,
        messages: opts.messages,
      }),
      timeoutMs: 300_000,
    },
  );
  const text = data.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
  if (!text) throw new Error("Claude bo'sh javob qaytardi");
  return { text, truncated: data.stop_reason === "max_tokens" };
}
