/**
 * Bot business logic, independent of Telegram so it can be tested directly.
 */
import { enqueue, getStore, NEEDS_APPROVAL, type Category, type Job } from "@content-factory/store";
import { config } from "@content-factory/orchestrator";

/**
 * Only allow-listed Telegram user ids may use the bot: it spends API credits
 * and creates content in the brand's name. Empty list → nobody.
 */
export function isAllowed(userId: number | undefined): boolean {
  const ids = (process.env.TELEGRAM_ALLOWED_USERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return !!userId && ids.includes(String(userId));
}

export const aiReady = () => !!(config.anthropic.key() || config.openai.key());

export async function listBrands() {
  return (await getStore().list("brands")).sort((a, b) => a.name.localeCompare(b.name));
}

export async function listTemplates() {
  return getStore().list("templates");
}

export interface BriefInput {
  chatId: number;
  brandId?: string;
  category: Category;
  brief: string;
  format?: "9:16" | "1:1" | "16:9";
}

/** Brief from Telegram → project → AI generation (→ render → video back to the chat). */
export async function createFromBrief(i: BriefInput) {
  if (!aiReady()) throw new Error("AI kalitlari kiritilmagan — hozircha faqat /shablonlar ishlaydi.");
  const brief = i.brief.trim();
  if (brief.length < 10) throw new Error("Brif juda qisqa — kamida bir-ikki gap yozing.");
  const s = getStore();
  const title = brief.split(/[.\n!?]/)[0]!.slice(0, 80) || "Telegram brif";
  const p = await s.put("projects", {
    title,
    brandId: i.brandId,
    format: i.format ?? "9:16",
    mode: "STANDARD",
    category: i.category,
    brief,
    targetSeconds: 30,
    status: "draft",
    approval: { required: NEEDS_APPROVAL.includes(i.category), approved: false },
    telegramChatId: i.chatId,
  });
  const job = await enqueue("ai-generate", { projectId: p.id, render: true }, { projectId: p.id, notifyChatId: i.chatId });
  return { project: p, job };
}

/** Template → project → render (works with no AI keys). */
export async function createFromTemplate(chatId: number, templateId: string, brandId?: string) {
  const s = getStore();
  const t = await s.get("templates", templateId);
  if (!t) throw new Error("Shablon topilmadi");
  const timeline = structuredClone(t.timeline) as any;
  const p = await s.put("projects", {
    title: t.name,
    brandId,
    format: t.format,
    mode: "STANDARD",
    category: "general",
    brief: `Telegram: shablon ${t.name}`,
    targetSeconds: 30,
    status: "ready",
    timeline,
    approval: { required: false, approved: false },
    telegramChatId: chatId,
  });
  await s.put("revisions", { projectId: p.id, kind: "timeline", source: "template", note: `shablon: ${t.name}`, data: timeline });
  const job = await enqueue("render", { projectId: p.id }, { projectId: p.id, notifyChatId: chatId });
  return { project: p, job };
}

const LABEL: Record<Job["status"], string> = { queued: "⏳ navbatda", running: "⚙️ ishlamoqda", done: "✅ tayyor", failed: "❌ xato", cancelled: "⛔ bekor" };

export async function statusText(chatId: number) {
  const jobs = (await getStore().list("jobs", (j) => j.notifyChatId === chatId)).slice(0, 8);
  if (!jobs.length) return "Sizda hali job yo‘q.";
  return jobs
    .map((j) => `${LABEL[j.status]} ${j.type}${j.status === "running" ? ` ${j.progress}%` : ""}${j.error ? ` — ${j.error.slice(0, 120)}` : ""}`)
    .join("\n");
}
