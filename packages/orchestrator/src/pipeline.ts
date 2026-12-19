/**
 * AI Orchestrator: who does what.
 *   ChatGPT  → script (hook, concept, storyboard)      [fallback: Claude, labelled]
 *   Claude   → Timeline JSON, validated by zod, auto-repaired up to 3 times
 *   Claude   → text-command edits of an existing timeline (same validation)
 *   Gemini   → reference analysis, transcription        (reference.ts)
 * Unverified AI output is never executed: only validated JSON reaches the renderer.
 */
import { Timeline, type TimelineInput } from "@content-factory/schema";
import type { Asset, Brand, Project, Script } from "@content-factory/store";
import { config, NotConfiguredError } from "./config";
import { claude, type ChatTurn } from "./providers/anthropic";
import { chatgpt } from "./providers/openai";
import { extractJson } from "./providers/http";
import {
  EDIT_SYSTEM,
  SCRIPT_SCHEMA,
  SCRIPT_SYSTEM,
  scriptInput,
  timelineInput,
  timelineSystem,
} from "./prompts";

type Log = (m: string) => void;

export async function writeScript(p: Project, brand: Brand | null | undefined, log: Log = () => {}): Promise<Script> {
  const input = scriptInput(p, brand, p.referenceAnalysis);
  let raw: unknown;
  let source: string;
  if (config.openai.key()) {
    log("ChatGPT: ssenariy yozilmoqda");
    raw = extractJson(await chatgpt({ instructions: SCRIPT_SYSTEM, input, schema: SCRIPT_SCHEMA }));
    source = `chatgpt:${config.openai.model()}`;
  } else if (config.anthropic.key()) {
    log("ChatGPT sozlanmagan — ssenariyni Claude yozmoqda");
    const r = await claude({ system: SCRIPT_SYSTEM + "\nFaqat JSON qaytar.", messages: [{ role: "user", content: input }] });
    raw = extractJson(r.text);
    source = `claude:${config.anthropic.model()} (fallback)`;
  } else {
    throw new NotConfiguredError("Ssenariy uchun ChatGPT yoki Claude", ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"]);
  }
  const s = raw as Omit<Script, "source">;
  if (!s?.hook || !Array.isArray(s.scenes) || s.scenes.length === 0) throw new Error("ssenariy formati noto'g'ri");
  s.scenes = s.scenes.map((sc, i) => ({
    ...sc,
    id: (sc.id || `s${i + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/^[-_]+/, "").slice(0, 40) || `s${i + 1}`,
  }));
  return { ...s, source };
}

/** Ask a model for JSON, validate with the real schema, feed errors back until valid. */
export async function validatedTimeline(
  ask: (history: ChatTurn[]) => Promise<string>,
  firstMessage: string,
  log: Log,
  maxRepairs = 3,
): Promise<{ timeline: TimelineInput; attempts: number }> {
  const history: ChatTurn[] = [{ role: "user", content: firstMessage }];
  for (let attempt = 1; attempt <= maxRepairs + 1; attempt++) {
    const text = await ask(history);
    history.push({ role: "assistant", content: text });
    let parsed: unknown;
    let problems: string[] = [];
    try {
      parsed = extractJson(text);
      const res = Timeline.safeParse(parsed);
      if (res.success) return { timeline: parsed as TimelineInput, attempts: attempt };
      problems = res.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    } catch (e) {
      problems = [`JSON o'qilmadi: ${(e as Error).message}`];
    }
    log(`validatsiya xatolari (${problems.length}), tuzatish so'ralmoqda — urinish ${attempt}`);
    history.push({
      role: "user",
      content: `JSON sxemadan o'tmadi. Xatolar:\n- ${problems.slice(0, 40).join("\n- ")}\nTuzatilgan TO'LIQ JSON'ni qaytar.`,
    });
  }
  throw new Error("AI yaroqli timeline bera olmadi (validatsiya). Tafsilot job logida.");
}

function technicalDirector(): { ask: (system: string) => (h: ChatTurn[]) => Promise<string>; label: string } {
  if (config.anthropic.key()) {
    return {
      label: `claude:${config.anthropic.model()}`,
      ask: (system) => async (h) => (await claude({ system, messages: h, maxTokens: 32000 })).text,
    };
  }
  if (config.openai.key()) {
    return {
      label: `chatgpt:${config.openai.model()} (fallback)`,
      ask: (system) => async (h) =>
        chatgpt({ instructions: system, input: h.map((t) => `${t.role.toUpperCase()}:\n${t.content}`).join("\n\n") }),
    };
  }
  throw new NotConfiguredError("Montaj rejasi uchun Claude", ["ANTHROPIC_API_KEY"]);
}

export async function buildTimeline(p: Project, script: Script, brand: Brand | null | undefined, assets: Asset[], log: Log = () => {}) {
  const td = technicalDirector();
  log(`${td.label}: timeline yozilmoqda`);
  const r = await validatedTimeline(td.ask(timelineSystem()), timelineInput(p, script, brand, assets), log);
  return { ...r, source: td.label };
}

export async function editTimeline(current: TimelineInput, instruction: string, log: Log = () => {}) {
  const td = technicalDirector();
  log(`${td.label}: buyruq bajarilmoqda — "${instruction.slice(0, 80)}"`);
  const msg = `Joriy Timeline JSON:\n${JSON.stringify(current)}\n\nBuyruq: ${instruction}`;
  const r = await validatedTimeline(td.ask(EDIT_SYSTEM()), msg, log);
  return { ...r, source: td.label };
}

export const ASSISTANT_SYSTEM = `Sen CONTENT FACTORY platformasining AI yordamchisisan (Claude, Technical Director).
Foydalanuvchiga video g'oya, ssenariy, montaj, motion dizayn, brend uslubi va platformadan foydalanish bo'yicha yordam ber.
O'zbek tilida, aniq va amaliy javob ber. Platformada mavjud bo'lmagan funksiyani bor deb aytma.`;

export async function assistantReply(history: ChatTurn[], context?: string) {
  const system = context ? `${ASSISTANT_SYSTEM}\n\nKontekst:\n${context}` : ASSISTANT_SYSTEM;
  return (await claude({ system, messages: history, maxTokens: 4000 })).text;
}

/** Flow Assisted: a prompt pack the user pastes into Google Flow; results come back via upload. */
export async function flowPromptPack(p: Project, script?: Script): Promise<{ prompts: { scene: string; prompt: string }[]; source: string }> {
  if (script && !config.anthropic.key() && !config.openai.key()) {
    return {
      source: "ssenariydan (AI'siz)",
      prompts: script.scenes.map((s) => ({
        scene: s.id,
        prompt: `${s.visual}. Vertical ${p.format}, cinematic, realistic lighting, no text on screen.`,
      })),
    };
  }
  const system =
    "Sen video prompt muhandisisan. Har sahna uchun Google Flow / Veo uchun inglizcha, kinematografik, aniq prompt yoz (subyekt, harakat, kamera, yorug'lik, kayfiyat). Ekranda matn bo'lmasin. Faqat JSON: {\"prompts\":[{\"scene\":\"id\",\"prompt\":\"...\"}]}";
  const input = `Format ${p.format}. Brif: ${p.brief}\n${script ? `Ssenariy: ${JSON.stringify(script.scenes)}` : ""}`;
  if (config.anthropic.key()) {
    const r = await claude({ system, messages: [{ role: "user", content: input }], maxTokens: 4000 });
    return { ...(extractJson(r.text) as any), source: "claude" };
  }
  if (config.openai.key()) {
    return { ...(extractJson(await chatgpt({ instructions: system, input })) as any), source: "chatgpt" };
  }
  throw new NotConfiguredError("Prompt paketi uchun AI (yoki avval ssenariy)", ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"]);
}
