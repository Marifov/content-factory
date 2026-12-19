"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./ui";

type M = { id: string; role: "user" | "assistant"; content: string };

export function Chat({ thread, projectId, initial, enabled }: { thread: string; projectId?: string; initial: M[]; enabled: boolean }) {
  const [msgs, setMsgs] = useState<M[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [msgs]);
  const send = async () => {
    const m = text.trim();
    if (!m) return;
    setBusy(true);
    setErr(null);
    setMsgs((x) => [...x, { id: `tmp-${Date.now()}`, role: "user", content: m }]);
    setText("");
    try {
      const r = await api<M>("/api/assistant", { method: "POST", json: { thread, message: m, projectId } });
      setMsgs((x) => [...x, r]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <div className="chat">
        {msgs.length === 0 ? <div className="empty">Savol bering: g‘oya, ssenariy, hook, montaj ritmi, brend uslubi…</div> : null}
        {msgs.map((m) => <div key={m.id} className={`msg ${m.role}`}>{m.content}</div>)}
        {busy ? <div className="msg assistant muted">Claude yozmoqda…</div> : null}
        <div ref={end} />
      </div>
      {err ? <div className="err small" style={{ marginTop: 8 }}>{err}</div> : null}
      <div className="row" style={{ marginTop: 12 }}>
        <textarea rows={2} style={{ flex: 1, minHeight: 50 }} value={text} disabled={!enabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={enabled ? "Xabar… (Enter — yuborish)" : "Claude kaliti kiritilmagan"} />
        <button className="btn primary" disabled={!enabled || busy || !text.trim()} onClick={send}>Yuborish</button>
      </div>
    </div>
  );
}
