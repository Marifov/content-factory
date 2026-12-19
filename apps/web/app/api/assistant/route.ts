import { assistantReply, config, NotConfiguredError } from "@content-factory/orchestrator";
import { body, db, fail, ok } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const thread = new URL(req.url).searchParams.get("thread") ?? "general";
  const s = await db();
  return ok((await s.list("chats", (c) => c.threadId === thread)).reverse());
}

export async function POST(req: Request) {
  try {
    if (!config.anthropic.key()) throw new NotConfiguredError("AI Assistant (Claude)", ["ANTHROPIC_API_KEY"]);
    const { thread = "general", message, projectId } = await body<{ thread?: string; message: string; projectId?: string }>(req);
    if (!message?.trim()) throw new Error("xabar bo'sh");
    const s = await db();
    await s.put("chats", { threadId: thread, role: "user", content: message.slice(0, 8000) });
    const history = (await s.list("chats", (c) => c.threadId === thread)).reverse().slice(-30);
    let context: string | undefined;
    if (projectId) {
      const p = await s.get("projects", projectId);
      if (p) context = `Loyiha "${p.title}" (${p.mode}, ${p.format}). Brif: ${p.brief}\n${p.script ? `Ssenariy: ${JSON.stringify(p.script).slice(0, 6000)}` : ""}`;
    }
    const reply = await assistantReply(history.map((h) => ({ role: h.role, content: h.content })), context);
    const saved = await s.put("chats", { threadId: thread, role: "assistant", content: reply, provider: config.anthropic.model() });
    return ok(saved);
  } catch (e) {
    return fail(e);
  }
}
