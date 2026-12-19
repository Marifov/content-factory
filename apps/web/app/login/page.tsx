"use client";
import { useState } from "react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (r.ok) {
      const next = new URLSearchParams(location.search).get("next");
      location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } else {
      setErr((await r.json().catch(() => ({}))).error ?? "xato");
      setBusy(false);
    }
  };
  return (
    <div style={{ maxWidth: 380, margin: "12vh auto" }} className="card stack">
      <h1>Kirish</h1>
      <p className="sub">CONTENT FACTORY jamoa paroli</p>
      <input className="input" type="password" value={pw} autoFocus onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      {err ? <div className="err small">{err}</div> : null}
      <button className="btn primary" disabled={busy || !pw} onClick={submit}>Kirish</button>
    </div>
  );
}
