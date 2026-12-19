/**
 * CONTENT FACTORY Telegram bot.
 *   /start, /yangi (brif → video), /shablonlar, /holat, /brendlar, /id
 * Finished videos are sent back by the worker (job.notifyChatId).
 * News / medical videos come with a reminder: approval happens on the platform.
 */
import { Bot, InlineKeyboard, type Context } from "grammy";
import { seed, type Category } from "@content-factory/store";
import { config } from "@content-factory/orchestrator";
import { aiReady, createFromBrief, createFromTemplate, isAllowed, listBrands, listTemplates, statusText } from "./logic";
import { loadEnv, repoRoot } from "../../worker/src/env";

loadEnv();
const token = config.telegram.token();
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN kiritilmagan (.env). Bot ishga tushmadi.");
  process.exit(1);
}
await seed(repoRoot());

type Draft = { step: "brand" | "category" | "brief"; brandId?: string; category?: Category };
const drafts = new Map<number, Draft>();
const bot = new Bot(token);

// access control before anything else
bot.use(async (ctx, next) => {
  if (ctx.message?.text === "/id") return ctx.reply(`Sizning Telegram ID: ${ctx.from?.id}`);
  if (!isAllowed(ctx.from?.id)) {
    return ctx.reply(
      `Ruxsat yo‘q. Administrator .env dagi TELEGRAM_ALLOWED_USERS ga ID raqamingizni qo‘shishi kerak: ${ctx.from?.id ?? "?"}`,
    );
  }
  return next();
});

const HELP = `CONTENT FACTORY bot
/yangi — brif yozing, AI ssenariy + montaj qiladi va tayyor videoni yuboraman
/shablonlar — tayyor shablondan video (AI kalitisiz ham ishlaydi)
/holat — joblaringiz holati
/brendlar — brendlar ro‘yxati
/id — Telegram ID'ingiz`;

bot.command("start", (ctx) => ctx.reply(HELP + (aiReady() ? "" : "\n\n⚠️ AI kalitlari kiritilmagan: /yangi hozircha o‘chiq.")));
bot.command("help", (ctx) => ctx.reply(HELP));
bot.command("holat", async (ctx) => ctx.reply(await statusText(ctx.chat.id)));
bot.command("brendlar", async (ctx) => ctx.reply((await listBrands()).map((b) => `• ${b.name}`).join("\n") || "Brend yo‘q"));

bot.command("yangi", async (ctx) => {
  if (!aiReady()) return ctx.reply("AI kalitlari (ANTHROPIC_API_KEY / OPENAI_API_KEY) kiritilmagan. Hozircha /shablonlar dan foydalaning.");
  drafts.set(ctx.chat.id, { step: "brand" });
  const kb = new InlineKeyboard();
  (await listBrands()).forEach((b, i) => { kb.text(b.name, `brand:${b.id}`); if (i % 2 === 1) kb.row(); });
  kb.row().text("Brendsiz", "brand:-");
  return ctx.reply("Qaysi brend uchun?", { reply_markup: kb });
});

bot.callbackQuery(/^brand:(.+)$/, async (ctx) => {
  const d = drafts.get(ctx.chat!.id);
  if (!d) return ctx.answerCallbackQuery("/yangi dan boshlang");
  d.brandId = ctx.match[1] === "-" ? undefined : ctx.match[1];
  d.step = "category";
  await ctx.answerCallbackQuery();
  const kb = new InlineKeyboard()
    .text("Umumiy", "cat:general").text("Reklama", "cat:ads").row()
    .text("Ta'lim", "cat:education").text("Yangilik ⚠️", "cat:news").text("Tibbiy ⚠️", "cat:medical");
  return ctx.editMessageText("Kontent turi? (⚠️ — e‘londan oldin inson tasdig‘i majburiy)", { reply_markup: kb });
});

bot.callbackQuery(/^cat:(.+)$/, async (ctx) => {
  const d = drafts.get(ctx.chat!.id);
  if (!d) return ctx.answerCallbackQuery("/yangi dan boshlang");
  d.category = ctx.match[1] as Category;
  d.step = "brief";
  await ctx.answerCallbackQuery();
  return ctx.editMessageText("Endi brifni bitta xabarda yozing: nima haqida, kimga, asosiy fikr, CTA. (Faqat tasdiqlangan faktlar.)");
});

bot.callbackQuery(/^tpl:(.+)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  try {
    const { project } = await createFromTemplate(ctx.chat!.id, ctx.match[1]!);
    return ctx.editMessageText(`🎬 “${project.title}” render navbatiga qo‘yildi. Tayyor bo‘lgach videoni yuboraman.`);
  } catch (e) {
    return ctx.reply(`❌ ${(e as Error).message}`);
  }
});

bot.command("shablonlar", async (ctx) => {
  const ts = await listTemplates();
  if (!ts.length) return ctx.reply("Shablon yo‘q");
  const kb = new InlineKeyboard();
  ts.forEach((t) => kb.text(t.name.slice(0, 40), `tpl:${t.id}`).row());
  return ctx.reply("Shablonni tanlang:", { reply_markup: kb });
});

bot.on("message:text", async (ctx: Context) => {
  const chatId = ctx.chat!.id;
  const d = drafts.get(chatId);
  if (!d || d.step !== "brief") return ctx.reply(HELP);
  try {
    const { project } = await createFromBrief({ chatId, brandId: d.brandId, category: d.category ?? "general", brief: ctx.message!.text! });
    drafts.delete(chatId);
    const warn = project.approval.required ? "\n⚠️ Bu kontent e‘londan oldin platformada inson tomonidan tasdiqlanishi kerak." : "";
    return ctx.reply(`✍️ “${project.title}” — ssenariy va montaj boshlandi. Tayyor video shu yerga keladi. /holat${warn}`);
  } catch (e) {
    return ctx.reply(`❌ ${(e as Error).message}`);
  }
});

bot.catch((err) => console.error("[bot]", err.error));
await bot.api.setMyCommands([
  { command: "yangi", description: "Brifdan video" },
  { command: "shablonlar", description: "Shablondan video" },
  { command: "holat", description: "Joblar holati" },
  { command: "brendlar", description: "Brendlar" },
  { command: "id", description: "Telegram ID" },
]);
console.log("[bot] ishga tushdi");
await bot.start();
