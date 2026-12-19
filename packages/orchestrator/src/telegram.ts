/** Minimal Telegram Bot API client (sendMessage / sendVideo). */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { config, NotConfiguredError, ProviderError } from "./config";

const api = (method: string) => {
  const token = config.telegram.token();
  if (!token) throw new NotConfiguredError("Telegram", ["TELEGRAM_BOT_TOKEN"]);
  return `${process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org"}/bot${token}/${method}`;
};

async function call(method: string, init: RequestInit) {
  const r = await fetch(api(method), init);
  const j = (await r.json()) as { ok: boolean; description?: string; result?: any };
  if (!j.ok) throw new ProviderError("Telegram", r.status, j.description ?? "xato");
  return j.result;
}

export function tgSendMessage(chatId: number | string, text: string) {
  return call("sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
}

/** Bot API upload limit is 50 MB. */
export async function tgSendVideo(chatId: number | string, file: string, caption?: string) {
  const fd = new FormData();
  fd.set("chat_id", String(chatId));
  if (caption) fd.set("caption", caption.slice(0, 1000));
  fd.set("supports_streaming", "true");
  fd.set("video", new Blob([readFileSync(file)], { type: "video/mp4" }), basename(file));
  return call("sendVideo", { method: "POST", body: fd });
}
