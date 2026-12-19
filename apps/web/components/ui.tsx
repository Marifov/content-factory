"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** fetch JSON; throws Error with the server's `error` message */
export async function api<T = any>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json", ...(init?.headers ?? {}) } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const issues = Array.isArray((data as any).issues) ? `\n- ${(data as any).issues.slice(0, 12).join("\n- ")}` : "";
    throw new Error(((data as any).error ?? `HTTP ${r.status}`) + (issues && !(data as any).error?.includes("- ") ? issues : ""));
  }
  return data as T;
}

/** Button that runs an async action, shows busy state and the error message. */
export function ActionButton({
  children, action, className = "btn", disabled, confirm, refresh = true, onDone,
}: {
  children: React.ReactNode;
  action: () => Promise<unknown>;
  className?: string;
  disabled?: boolean | string;
  confirm?: string;
  refresh?: boolean;
  onDone?: (r: unknown) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reason = typeof disabled === "string" ? disabled : undefined;
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button
        className={className}
        disabled={!!disabled || busy}
        title={reason}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setErr(null);
          try {
            const r = await action();
            onDone?.(r);
            if (refresh) router.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "…" : children}
      </button>
      {reason ? <span className="small muted">{reason}</span> : null}
      {err ? <span className="small err" style={{ whiteSpace: "pre-wrap", maxWidth: 520 }}>{err}</span> : null}
    </span>
  );
}

const STATUS: Record<string, [string, string]> = {
  queued: ["navbatda", "info"], running: ["ishlamoqda", "warn"], done: ["tayyor", "ok"], failed: ["xato", "err"], cancelled: ["bekor", ""],
  draft: ["qoralama", ""], generating: ["AI yozmoqda", "warn"], ready: ["tayyor", "info"], rendering: ["render", "warn"], rendered: ["render tayyor", "ok"],
};
export function Status({ s }: { s: string }) {
  const [label, cls] = STATUS[s] ?? [s, ""];
  return <span className={`badge ${cls}`}>{label}</span>;
}

/** Re-renders the server page every `ms` while `active` is true (job progress). */
export function AutoRefresh({ active, ms = 2500 }: { active: boolean; ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), ms);
    return () => clearInterval(t);
  }, [active, ms, router]);
  return null;
}

export function NotConfigured({ what, vars }: { what: string; vars: string[] }) {
  return (
    <div className="notice">
      <b>{what}</b> uchun API kaliti kiritilmagan. <code>.env</code> faylida: {vars.map((v) => <code key={v}> {v}</code>)} — keyin web va worker'ni qayta ishga tushiring.
    </div>
  );
}
