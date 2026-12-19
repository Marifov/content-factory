/**
 * All external services are configured ONLY through environment variables
 * (see .env.example at the repo root). Nothing is hard-wired: a missing key
 * means the feature reports "sozlanmagan" — it never pretends to work.
 */
export type ProviderId = "anthropic" | "openai" | "gemini" | "veo" | "voicelab" | "telegram" | "supabase" | "r2";

const env = (k: string) => {
  const v = process.env[k];
  return v && v.trim() ? v.trim() : undefined;
};

export const config = {
  anthropic: {
    key: () => env("ANTHROPIC_API_KEY"),
    model: () => env("ANTHROPIC_MODEL") ?? "claude-opus-5-5",
    baseUrl: () => env("ANTHROPIC_BASE_URL") ?? "https://api.anthropic.com",
  },
  openai: {
    key: () => env("OPENAI_API_KEY"),
    model: () => env("OPENAI_MODEL") ?? "gpt-6.2-sol",
    imageModel: () => env("OPENAI_IMAGE_MODEL") ?? "gpt-image-2",
    baseUrl: () => env("OPENAI_BASE_URL") ?? "https://api.openai.com",
  },
  gemini: {
    key: () => env("GEMINI_API_KEY"),
    model: () => env("GEMINI_MODEL") ?? "gemini-3.8-flash",
    baseUrl: () => env("GEMINI_BASE_URL") ?? "https://generativelanguage.googleapis.com",
  },
  veo: {
    key: () => env("GEMINI_API_KEY"),
    model: () => env("VEO_MODEL") ?? "veo-3.1-generate-preview",
  },
  voicelab: {
    url: () => env("VOICELAB_TTS_URL"),
    key: () => env("VOICELAB_API_KEY"),
    voiceId: () => env("VOICELAB_VOICE_ID"),
  },
  telegram: {
    token: () => env("TELEGRAM_BOT_TOKEN"),
    publishChatId: () => env("TELEGRAM_PUBLISH_CHAT_ID"),
  },
};

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  role: string;
  configured: boolean;
  model?: string;
  missing: string[];
  note?: string;
}

export function providerStatus(): ProviderStatus[] {
  const s = (id: ProviderId, name: string, role: string, vars: string[], model?: string, note?: string): ProviderStatus => {
    const missing = vars.filter((v) => !env(v));
    return { id, name, role, configured: missing.length === 0, model, missing, note };
  };
  return [
    s("anthropic", "Claude", "Technical Director — montaj rejasi, timeline JSON, AI tahrir, AI Assistant", ["ANTHROPIC_API_KEY"], config.anthropic.model()),
    s("openai", "ChatGPT", "Creative Director — ssenariy, hook, storyboard, rasm", ["OPENAI_API_KEY"], `${config.openai.model()} · ${config.openai.imageModel()}`),
    s("gemini", "Gemini", "Media Analyst — referens va video tahlili, transkripsiya", ["GEMINI_API_KEY"], config.gemini.model()),
    s("veo", "Veo (Gemini API)", "AI Video Studio — avtomatik generativ video", ["GEMINI_API_KEY"], config.veo.model(),
      "Google Flow'ning ommaviy API'si yo'q: Flow uchun 'Flow Assisted' rejimi ishlatiladi."),
    s("voicelab", "VoiceLab", "O'zbekcha diktor (TTS)", ["VOICELAB_TTS_URL", "VOICELAB_API_KEY"], undefined,
      "So'rov formati packages/render-core/src/audio/voicelab.ts da — VoiceLab hujjatiga moslang."),
    s("telegram", "Telegram Bot", "Bot va kanalga e'lon", ["TELEGRAM_BOT_TOKEN"]),
    s("supabase", "Supabase", "Ma'lumotlar bazasi (o'rnatilmasa — lokal fayl bazasi)", ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]),
    s("r2", "Cloudflare R2", "Media zaxira nusxasi (o'rnatilmasa — lokal disk)", ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]),
  ];
}

export class NotConfiguredError extends Error {
  constructor(public provider: string, public vars: string[]) {
    super(`${provider} sozlanmagan: .env faylida ${vars.join(", ")} kiriting`);
    this.name = "NotConfiguredError";
  }
}

export class ProviderError extends Error {
  constructor(public provider: string, public status: number, body: string) {
    super(`${provider} xatosi (${status}): ${body.slice(0, 600)}`);
    this.name = "ProviderError";
  }
}
