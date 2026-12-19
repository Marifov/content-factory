"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
import type { Asset } from "@content-factory/store";
import { previewResolve } from "@content-factory/render-core/src/remotion/preview";
import { api } from "./ui";
import { Preview } from "./Preview";

type TL = any;
type Sel = { scene: number; layer: number | null };
const PRESETS = ["none", "fade", "slideUp", "slideDown", "slideLeft", "slideRight", "pop", "blurIn", "zoomIn", "maskUp"];

let uid = 0;
const newId = (prefix: string, taken: string[]) => {
  let id = `${prefix}${++uid}`;
  while (taken.includes(id)) id = `${prefix}${++uid}`;
  return id;
};

export function Editor({ projectId, initial, assets, ai }: { projectId: string; initial: TL; assets: Asset[]; ai: boolean }) {
  const router = useRouter();
  const [tl, setTl] = useState<TL>(() => structuredClone(initial));
  const [sel, setSel] = useState<Sel>({ scene: 0, layer: null });
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [frame, setFrame] = useState(0);
  const [cmd, setCmd] = useState("");
  const player = useRef<PlayerRef>(null);

  const resolved = useMemo(() => { try { return { r: previewResolve(tl), e: null }; } catch (e) { return { r: null, e: (e as Error).message }; } }, [tl]);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const h = (e: { detail: { frame: number } }) => setFrame(e.detail.frame);
    p.addEventListener("frameupdate", h);
    return () => p.removeEventListener("frameupdate", h);
  });

  const mutate = (fn: (d: TL) => void) => {
    setTl((cur: TL) => { const d = structuredClone(cur); fn(d); return d; });
    setDirty(true);
    setMsg(null);
  };
  const scene = tl.scenes[sel.scene];
  const layer = sel.layer !== null ? scene?.layers?.[sel.layer] : null;
  const setScene = (k: string, v: unknown) => mutate((d) => { if (v === "" || v === undefined) delete d.scenes[sel.scene][k]; else d.scenes[sel.scene][k] = v; });
  const setLayer = (k: string, v: unknown) => mutate((d) => { const l = d.scenes[sel.scene].layers[sel.layer!]; if (v === "" || v === undefined || Number.isNaN(v)) delete l[k]; else l[k] = v; });
  const setMotion = (which: "enter" | "exit", k: string, v: unknown) => mutate((d) => {
    const l = d.scenes[sel.scene].layers[sel.layer!];
    if (k === "type" && v === "none" && which === "exit") { delete l.exit; return; }
    l[which] = { ...(l[which] ?? { type: "fade" }), [k]: v };
  });

  const fps = resolved.r?.meta.fps ?? 30;
  const total = resolved.r?.durationInFrames ?? 1;
  const pxPerFrame = Math.max(0.6, 900 / total);
  const seek = (f: number) => { player.current?.seekTo(f); setFrame(f); };

  const addLayer = (type: string) => mutate((d) => {
    const s = d.scenes[sel.scene];
    s.layers ??= [];
    const id = newId(type.slice(0, 3), s.layers.map((l: any) => l.id));
    const base: Record<string, any> = {
      text: { type: "text", text: "Yangi matn", size: 90, enter: { type: "slideUp" } },
      shape: { type: "shape", shape: "rect", width: 600, height: 160, radius: 24, enter: { type: "pop" } },
      counter: { type: "counter", to: 100, size: 200, enter: { type: "zoomIn" } },
      particles: { type: "particles", count: 60 },
    };
    const media = assets.find((a) => a.kind === type);
    const l = type === "image" || type === "video"
      ? { type, src: media?.path, width: 1080, height: 1080, enter: { type: "fade" } }
      : base[type];
    if (!l || ((type === "image" || type === "video") && !media)) return;
    s.layers.push({ id, ...l });
    setSel({ scene: sel.scene, layer: s.layers.length - 1 });
  });

  const save = async () => {
    try {
      await api(`/api/projects/${projectId}`, { method: "PATCH", json: { timeline: tl, note: "Video Editor" } });
      setDirty(false);
      setMsg({ ok: true, text: "Saqlandi — yangi revision yaratildi" });
      router.refresh();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };

  const num = (v: string) => (v === "" ? undefined : Number(v));
  const sceneStart = resolved.r?.scenes[sel.scene]?.from ?? 0;

  return (
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) 400px" }}>
      <div className="stack">
        <div className="card">
          <div className="row between">
            <div className="row">
              <button className="btn primary" disabled={!dirty || !!resolved.e} onClick={save}>Saqlash</button>
              <button className="btn" disabled={!dirty} onClick={() => { setTl(structuredClone(initial)); setDirty(false); }}>Bekor</button>
              {dirty ? <span className="badge warn">saqlanmagan</span> : <span className="badge ok">saqlangan</span>}
            </div>
            <span className="small muted">kadr {frame} / {total} · {(frame / fps).toFixed(2)}s</span>
          </div>
          {msg ? <div className={`small ${msg.ok ? "okc" : "err"}`} style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{msg.text}</div> : null}
          {resolved.e ? <div className="notice err small" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{resolved.e}</div> : null}
        </div>

        {/* multi-layer timeline */}
        <div className="card">
          <h3>Timeline</h3>
          <div className="tl" onClick={(e) => {
            const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
            const x = e.clientX - rect.left + (e.currentTarget as HTMLDivElement).scrollLeft - 10;
            if ((e.target as HTMLElement).classList.contains("tl")) seek(Math.max(0, Math.min(total - 1, Math.round(x / pxPerFrame))));
          }}>
            <div style={{ width: total * pxPerFrame, position: "relative" }}>
              <div className="tl-label">Sahnalar</div>
              <div className="tl-row">
                {resolved.r?.scenes.map((s: any, i: number) => (
                  <div key={s.id} className={`tl-item scene ${sel.scene === i ? "sel" : ""}`}
                    style={{ left: s.from * pxPerFrame, width: s.durationInFrames * pxPerFrame - 2 }}
                    onClick={(ev) => { ev.stopPropagation(); setSel({ scene: i, layer: null }); seek(s.from + 1); }}>
                    {s.id}{s.transition ? ` · ${s.transition.type}` : ""}
                  </div>
                ))}
              </div>
              <div className="tl-label">Qatlamlar: {scene?.id}</div>
              {(scene?.layers ?? []).map((l: any, i: number) => {
                const st = sceneStart + Math.round((l.start ?? 0) * fps);
                const sd = resolved.r?.scenes[sel.scene]?.durationInFrames ?? 0;
                const len = l.duration !== undefined ? Math.round(l.duration * fps) : sd - Math.round((l.start ?? 0) * fps);
                return (
                  <div key={l.id} className="tl-row">
                    <div className={`tl-item layer ${sel.layer === i ? "sel" : ""}`}
                      style={{ left: st * pxPerFrame, width: Math.max(8, Math.min(len, sd) * pxPerFrame - 2) }}
                      onClick={(ev) => { ev.stopPropagation(); setSel({ scene: sel.scene, layer: i }); seek(st + Math.min(len - 1, Math.round(fps * ((l.enter?.delay ?? 0) + 0.8)))); }}>
                      {l.type}: {l.text ?? l.id}
                    </div>
                  </div>
                );
              })}
              {resolved.r?.scenes[sel.scene]?.voice ? (
                <>
                  <div className="tl-label">Diktor (taxminiy)</div>
                  <div className="tl-row">
                    <div className="tl-item" style={{ background: "#14382c", left: (resolved.r.scenes[sel.scene].voiceStart ?? 0) * fps * pxPerFrame, width: (resolved.r.scenes[sel.scene].voiceDuration ?? 0) * fps * pxPerFrame }}>
                      🎙 {resolved.r.scenes[sel.scene].voice}
                    </div>
                  </div>
                </>
              ) : null}
              <div className="tl-head" style={{ left: frame * pxPerFrame }} />
            </div>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="small muted">Qatlam qo‘shish:</span>
            {["text", "shape", "counter", "particles", "image", "video"].map((t) => (
              <button key={t} className="btn sm" onClick={() => addLayer(t)} disabled={(t === "image" || t === "video") && !assets.some((a) => a.kind === t)}
                title={(t === "image" || t === "video") && !assets.some((a) => a.kind === t) ? "Media Library'da bunday fayl yo‘q" : ""}>{t}</button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="small muted">Sahna:</span>
            <button className="btn sm" onClick={() => mutate((d) => { const id = newId("s", d.scenes.map((s: any) => s.id)); d.scenes.splice(sel.scene + 1, 0, { id, duration: 3, transition: { type: "fade" }, layers: [{ id: "t1", type: "text", text: "Yangi sahna", size: 100, enter: { type: "slideUp" } }] }); setSel({ scene: sel.scene + 1, layer: null }); })}>+ yangi</button>
            <button className="btn sm" onClick={() => mutate((d) => { const c = structuredClone(d.scenes[sel.scene]); c.id = newId(c.id + "-", d.scenes.map((s: any) => s.id)); d.scenes.splice(sel.scene + 1, 0, c); })}>nusxa</button>
            <button className="btn sm" disabled={sel.scene === 0} onClick={() => mutate((d) => { const [s] = d.scenes.splice(sel.scene, 1); d.scenes.splice(sel.scene - 1, 0, s); setSel({ scene: sel.scene - 1, layer: null }); })}>← chapga</button>
            <button className="btn sm" disabled={sel.scene >= tl.scenes.length - 1} onClick={() => mutate((d) => { const [s] = d.scenes.splice(sel.scene, 1); d.scenes.splice(sel.scene + 1, 0, s); setSel({ scene: sel.scene + 1, layer: null }); })}>o‘ngga →</button>
            <button className="btn sm danger" disabled={tl.scenes.length <= 1} onClick={() => { if (confirm("Sahnani o‘chirish?")) mutate((d) => { d.scenes.splice(sel.scene, 1); setSel({ scene: Math.max(0, sel.scene - 1), layer: null }); }); }}>o‘chirish</button>
          </div>
        </div>

        {ai ? (
          <div className="card">
            <h3>AI orqali tahrir</h3>
            <div className="row">
              <input className="input" style={{ flex: 1 }} value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="Masalan: outro sahnasiga telefon raqamini qo‘sh, fonni qoraroq qil" />
              <button className="btn primary" disabled={!cmd.trim() || dirty} title={dirty ? "Avval saqlang" : ""} onClick={async () => {
                try { await api(`/api/projects/${projectId}/edit`, { method: "POST", json: { instruction: cmd } }); setMsg({ ok: true, text: "AI tahrir navbatga qo‘yildi — tayyor bo‘lgach loyiha sahifasida yangi revision paydo bo‘ladi." }); setCmd(""); }
                catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
              }}>Bajarish</button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="stack">
        <div className="card"><Preview ref={player} timeline={tl} maxHeight={520} /></div>

        {scene && layer === null ? (
          <div className="card">
            <h3>Sahna: {scene.id}</h3>
            <div className="field"><label>Diktor matni (subtitr ham shundan)</label><textarea rows={3} value={scene.voice ?? ""} onChange={(e) => setScene("voice", e.target.value || undefined)} /></div>
            <div className="grid g2" style={{ marginTop: 10 }}>
              <div className="field"><label>Davomiylik (s, bo‘sh = ovozga qarab)</label><input className="input" type="number" step="0.1" value={scene.duration ?? ""} onChange={(e) => setScene("duration", num(e.target.value))} /></div>
              <div className="field"><label>O‘tish</label>
                <select value={scene.transition?.type ?? "none"} onChange={(e) => setScene("transition", e.target.value === "none" ? undefined : { ...(scene.transition ?? {}), type: e.target.value })}>
                  {["none", "fade", "slide", "wipe", "zoom"].map((t) => <option key={t}>{t}</option>)}
                </select></div>
            </div>
            <div className="field" style={{ marginTop: 10 }}><label>Fon ranglari (vergul bilan)</label>
              <input className="input" value={(scene.background?.colors ?? []).join(", ")} onChange={(e) => {
                const colors = e.target.value.split(",").map((x) => x.trim()).filter(Boolean);
                setScene("background", colors.length ? { ...(scene.background ?? { type: "linear" }), colors } : undefined);
              }} /></div>
            <p className="small muted">Qatlamni tahrirlash uchun timeline'da uni bosing.</p>
          </div>
        ) : null}

        {layer ? (
          <div className="card">
            <div className="row between">
              <h3>{layer.type}: {layer.id}</h3>
              <div className="row">
                <button className="btn sm" disabled={sel.layer === 0} title="pastroq qatlam" onClick={() => mutate((d) => { const ls = d.scenes[sel.scene].layers; const [l] = ls.splice(sel.layer!, 1); ls.splice(sel.layer! - 1, 0, l); setSel({ ...sel, layer: sel.layer! - 1 }); })}>↓</button>
                <button className="btn sm" disabled={sel.layer === scene.layers.length - 1} title="yuqoriroq qatlam" onClick={() => mutate((d) => { const ls = d.scenes[sel.scene].layers; const [l] = ls.splice(sel.layer!, 1); ls.splice(sel.layer! + 1, 0, l); setSel({ ...sel, layer: sel.layer! + 1 }); })}>↑</button>
                <button className="btn sm danger" onClick={() => mutate((d) => { d.scenes[sel.scene].layers.splice(sel.layer!, 1); setSel({ ...sel, layer: null }); })}>o‘chirish</button>
              </div>
            </div>
            {layer.type === "text" ? (
              <>
                <div className="field"><label>Matn</label><textarea rows={2} value={layer.text} onChange={(e) => setLayer("text", e.target.value)} /></div>
                <div className="grid g3" style={{ marginTop: 8 }}>
                  <div className="field"><label>O‘lcham</label><input className="input" type="number" value={layer.size ?? 72} onChange={(e) => setLayer("size", num(e.target.value))} /></div>
                  <div className="field"><label>Rang</label><input className="input" value={layer.color ?? ""} placeholder="#FFFFFF" onChange={(e) => setLayer("color", e.target.value || undefined)} /></div>
                  <div className="field"><label>Kinetik</label>
                    <select value={layer.kinetic?.mode ?? ""} onChange={(e) => setLayer("kinetic", e.target.value ? { ...(layer.kinetic ?? { preset: "slideUp" }), mode: e.target.value } : undefined)}>
                      <option value="">yo‘q</option><option value="words">so‘zlar</option><option value="chars">harflar</option><option value="lines">qatorlar</option>
                    </select></div>
                </div>
                {layer.kinetic ? (
                  <div className="field" style={{ marginTop: 8 }}><label>Kinetik preset</label>
                    <select value={layer.kinetic.preset ?? "slideUp"} onChange={(e) => setLayer("kinetic", { ...layer.kinetic, preset: e.target.value })}>{PRESETS.map((p) => <option key={p}>{p}</option>)}</select></div>
                ) : null}
              </>
            ) : null}
            {layer.type === "shape" ? (
              <div className="grid g3">
                <div className="field"><label>Shakl</label><select value={layer.shape} onChange={(e) => setLayer("shape", e.target.value)}>{["rect", "circle", "ring", "line"].map((s) => <option key={s}>{s}</option>)}</select></div>
                <div className="field"><label>Eni</label><input className="input" type="number" value={layer.width ?? 200} onChange={(e) => setLayer("width", num(e.target.value))} /></div>
                <div className="field"><label>Bo‘yi</label><input className="input" type="number" value={layer.height ?? 200} onChange={(e) => setLayer("height", num(e.target.value))} /></div>
                <div className="field"><label>Fill</label><input className="input" value={layer.fill ?? ""} onChange={(e) => setLayer("fill", e.target.value || undefined)} /></div>
                <div className="field"><label>Stroke</label><input className="input" value={layer.stroke ?? ""} onChange={(e) => setLayer("stroke", e.target.value || undefined)} /></div>
                <div className="field"><label>Radius</label><input className="input" type="number" value={layer.radius ?? 0} onChange={(e) => setLayer("radius", num(e.target.value))} /></div>
              </div>
            ) : null}
            {layer.type === "image" || layer.type === "video" ? (
              <div className="grid g2">
                <div className="field" style={{ gridColumn: "1 / -1" }}><label>Fayl</label>
                  <select value={layer.src} onChange={(e) => setLayer("src", e.target.value)}>{assets.filter((a) => a.kind === layer.type).map((a) => <option key={a.id} value={a.path}>{a.name}</option>)}</select></div>
                <div className="field"><label>Eni</label><input className="input" type="number" value={layer.width ?? 1080} onChange={(e) => setLayer("width", num(e.target.value))} /></div>
                <div className="field"><label>Bo‘yi</label><input className="input" type="number" value={layer.height ?? 1920} onChange={(e) => setLayer("height", num(e.target.value))} /></div>
                {layer.type === "video" ? <div className="field"><label>Boshidan kesish (s)</label><input className="input" type="number" step="0.1" value={layer.trimStart ?? 0} onChange={(e) => setLayer("trimStart", num(e.target.value))} /></div> : null}
              </div>
            ) : null}
            {layer.type === "counter" ? (
              <div className="grid g3">
                <div className="field"><label>Dan</label><input className="input" type="number" value={layer.from ?? 0} onChange={(e) => setLayer("from", num(e.target.value))} /></div>
                <div className="field"><label>Gacha</label><input className="input" type="number" value={layer.to} onChange={(e) => setLayer("to", num(e.target.value))} /></div>
                <div className="field"><label>Qo‘shimcha</label><input className="input" value={layer.suffix ?? ""} onChange={(e) => setLayer("suffix", e.target.value)} /></div>
              </div>
            ) : null}

            <h3 style={{ marginTop: 14 }}>Joylashuv va vaqt</h3>
            <div className="grid g3">
              {["x", "y", "start", "duration", "scale", "rotate", "opacity"].map((k) => (
                <div className="field" key={k}><label>{k}</label><input className="input" type="number" step={k === "scale" || k === "opacity" || k === "start" || k === "duration" ? "0.05" : "1"} value={layer[k] ?? ""} onChange={(e) => setLayer(k, num(e.target.value))} /></div>
              ))}
            </div>
            <h3 style={{ marginTop: 14 }}>Animatsiya</h3>
            {(["enter", "exit"] as const).map((w) => (
              <div className="grid g3" key={w} style={{ marginBottom: 8 }}>
                <div className="field"><label>{w === "enter" ? "Kirish" : "Chiqish"}</label>
                  <select value={layer[w]?.type ?? "none"} onChange={(e) => setMotion(w, "type", e.target.value)}>{PRESETS.map((p) => <option key={p}>{p}</option>)}</select></div>
                <div className="field"><label>kechikish (s)</label><input className="input" type="number" step="0.05" value={layer[w]?.delay ?? 0} onChange={(e) => setMotion(w, "delay", Number(e.target.value))} /></div>
                <div className="field"><label>davomiylik (s)</label><input className="input" type="number" step="0.05" value={layer[w]?.duration ?? 0.6} onChange={(e) => setMotion(w, "duration", Number(e.target.value))} /></div>
              </div>
            ))}
            <label className="row" style={{ color: "var(--text)" }}>
              <input type="checkbox" checked={!!layer.enter?.spring} onChange={(e) => setMotion("enter", "spring", e.target.checked ? { damping: 12, stiffness: 160, mass: 1 } : undefined)} /> kirishda spring (fizik prujina)
            </label>
            <details style={{ marginTop: 10 }}>
              <summary className="small muted" style={{ cursor: "pointer" }}>Keyframe treklar va to‘liq qatlam JSON</summary>
              <LayerJson layer={layer} onChange={(l) => mutate((d) => { d.scenes[sel.scene].layers[sel.layer!] = l; })} />
            </details>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function LayerJson({ layer, onChange }: { layer: any; onChange: (l: any) => void }) {
  const [text, setText] = useState(() => JSON.stringify(layer, null, 2));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setText(JSON.stringify(layer, null, 2)), [layer]);
  return (
    <div>
      <textarea className="mono" rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      {err ? <div className="err small">{err}</div> : null}
      <button className="btn sm" style={{ marginTop: 6 }} onClick={() => { try { onChange(JSON.parse(text)); setErr(null); } catch (e) { setErr((e as Error).message); } }}>Qo‘llash</button>
      <div className="small muted" style={{ marginTop: 6 }}>Trek namunasi: {`"tracks":[{"prop":"scale","keyframes":[{"t":0,"v":1},{"t":2,"v":1.2,"ease":"easeOut"}]}]`}</div>
    </div>
  );
}
