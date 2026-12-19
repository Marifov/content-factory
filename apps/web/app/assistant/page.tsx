import { config } from "@content-factory/orchestrator";
import { db } from "@/lib/server";
import { NotConfigured } from "@/components/ui";
import { Chat } from "@/components/Chat";

export const dynamic = "force-dynamic";

export default async function Assistant({ searchParams }: { searchParams: { project?: string } }) {
  const s = await db();
  const project = searchParams.project ? await s.get("projects", searchParams.project) : null;
  const thread = project ? `project-${project.id}` : "general";
  const history = (await s.list("chats", (c) => c.threadId === thread)).reverse();
  return (
    <>
      <div className="head">
        <div>
          <h1>AI Assistant</h1>
          <p className="sub">Claude — Technical Director. {project ? <>Kontekst: <b>{project.title}</b> (brif va ssenariy).</> : "Umumiy suhbat."}</p>
        </div>
      </div>
      {!config.anthropic.key() ? <div style={{ marginBottom: 16 }}><NotConfigured what="AI Assistant (Claude)" vars={["ANTHROPIC_API_KEY"]} /></div> : null}
      <Chat thread={thread} projectId={project?.id} initial={history.map((h) => ({ id: h.id, role: h.role, content: h.content }))} enabled={!!config.anthropic.key()} />
    </>
  );
}
