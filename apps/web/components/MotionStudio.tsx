"use client";
import { useMemo, useState } from "react";
import { Preview } from "./Preview";
import { ActionButton, api } from "./ui";

const PRESETS = ["slideUp", "slideDown", "slideLeft", "slideRight", "pop", "blurIn", "zoomIn", "maskUp", "fade"];
const LOOKS: Record<string, { bg: string[]; accent: string; deco: "ring" | "line" | "particles" | "none" }> = {
  "Halo": { bg: ["#16245A", "#070B1A"], accent: "#FFC83D", deco: "ring" },
  "Neon chiziq": { bg: ["#071226", "#0D2A3F"], accent: "#3EE0B0", deco: "line" },
  "Yulduzlar": { bg: ["#2A1450", "#0B0718"], accent: "#FF7AD9", deco: "particles" },
  "Toza": { bg: ["#0B0B0F", "#1C1C24"], accent: "#FFFFFF", deco: "none" },
};

export function MotionStudio({ projects }: { projects: { id: string; title: string; timeline?: any }[] }) {
  const [text, setText] = useState("BITTA BRIF.\nTAYYOR VIDEO.");
  const [mode, setMode] = useState<"words" | "chars" | "lines">("words");
  const [preset, setPreset] = useState("slideUp");
  const [stagger, setStagger] = useState(0.1);
  const [spring, setSpring] = useState(true);
  const [size, setSize] = useState(130);
  const [highlight, setHighlight] = useState("1");
  const [look, setLook] = useState("Halo");
  const [format, setFormat] = useState<"9:16" | "1:1" | "16:9">("9:16");
  const [projectId, setProjectId] = useState("");
  const L = LOOKS[look]!;

  const scene = useMemo(() => {
    const layers: any[] = [];
    const cy = format === "9:16" ? 900 : 540;
    const cx = format === "16:9" ? 960 : 540;
    if (L.deco === "ring") layers.push({ id: "deco", type: "shape", shape: "ring", x: cx, y: cy, width: 720, strokeWidth: 10, stroke: L.accent, glow: { color: L.accent, radius: 30 },
      tracks: [{ prop: "progress", keyframes: [{ t: 0.1, v: 0 }, { t: 1.4, v: 1, ease: "expoOut" }] }, { prop: "rotate", keyframes: [{ t: 0, v: -30 }, { t: 4, v: 20, ease: "linear" }] }] });
    if (L.deco === "line") layers.push({ id: "deco", type: "shape", shape: "line", x: cx, y: cy + size * 1.4, width: 700, strokeWidth: 8, stroke: L.accent, glow: { color: L.accent, radius: 16 },
      tracks: [{ prop: "progress", keyframes: [{ t: 0.3, v: 0 }, { t: 1.6, v: 1, ease: "easeInOut" }] }] });
    if (L.deco === "particles") layers.push({ id: "deco", type: "particles", count: 80, color: L.accent, opacity: 0.6 });
    layers.push({
      id: "title", type: "text", text, x: cx, y: cy, size, weight: 900, letterSpacing: -0.02, lineHeight: 1.05, maxWidth: format === "16:9" ? 1600 : 1000,
      highlightWords: highlight.split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => !Number.isNaN(n)),
      highlightColor: L.accent,
      kinetic: { mode, preset, stagger, duration: 0.7, ...(spring ? { spring: { damping: 13, stiffness: 150, mass: 1 } } : {}) },
      enter: { type: "none", delay: 0.3 },
    });
    return { id: "motion", duration: 4, transition: { type: "fade", duration: 0.5 }, background: { type: "radial", colors: L.bg }, layers };
  }, [text, mode, preset, stagger, spring, size, highlight, L, format]);

  const timeline = useMemo(() => ({
    version: 1, meta: { title: "Motion Studio", format }, music: { preset: "none" }, voice: { engine: "none" },
    captions: { enabled: false }, scenes: [scene],
  }), [scene, format]);

  const target = projects.find((p) => p.id === projectId);
  return (
    <div className="split">
      <div className="card stack">
        <div className="field"><label>Matn (yangi qator — Enter)</label><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <div className="grid g3">
          <div className="field"><label>Bo‘lish</label><select value={mode} onChange={(e) => setMode(e.target.value as any)}><option value="words">so‘zlar</option><option value="chars">harflar</option><option value="lines">qatorlar</option></select></div>
          <div className="field"><label>Harakat</label><select value={preset} onChange={(e) => setPreset(e.target.value)}>{PRESETS.map((p) => <option key={p}>{p}</option>)}</select></div>
          <div className="field"><label>Uslub</label><select value={look} onChange={(e) => setLook(e.target.value)}>{Object.keys(LOOKS).map((k) => <option key={k}>{k}</option>)}</select></div>
          <div className="field"><label>Stagger: {stagger.toFixed(2)}s</label><input type="range" min={0} max={0.4} step={0.01} value={stagger} onChange={(e) => setStagger(Number(e.target.value))} style={{ width: "100%" }} /></div>
          <div className="field"><label>O‘lcham: {size}</label><input type="range" min={40} max={260} value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: "100%" }} /></div>
          <div className="field"><label>Ajratilgan so‘zlar (indeks)</label><input className="input" value={highlight} onChange={(e) => setHighlight(e.target.value)} /></div>
          <div className="field"><label>Format</label><select value={format} onChange={(e) => setFormat(e.target.value as any)}><option>9:16</option><option>1:1</option><option>16:9</option></select></div>
        </div>
        <label className="row" style={{ color: "var(--text)" }}><input type="checkbox" checked={spring} onChange={(e) => setSpring(e.target.checked)} /> spring (fizik prujina)</label>

        <div className="card" style={{ padding: 14 }}>
          <h3>Loyihaga qo‘shish</h3>
          <div className="row">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} style={{ maxWidth: 320 }}>
              <option value="">— timeline’li loyiha —</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <ActionButton disabled={!target} action={async () => {
              const tl = structuredClone(target!.timeline);
              const ids = tl.scenes.map((s: any) => s.id);
              let id = "motion", n = 1;
              while (ids.includes(id)) id = `motion-${++n}`;
              tl.scenes.push({ ...scene, id });
              await api(`/api/projects/${target!.id}`, { method: "PATCH", json: { timeline: tl, note: "Motion Studio sahnasi" } });
            }}>Oxiriga sahna qo‘shish</ActionButton>
          </div>
          {target && target.timeline?.meta?.format !== format ? <div className="small muted" style={{ marginTop: 6 }}>Diqqat: loyiha formati {target.timeline?.meta?.format ?? "9:16"}, bu yerda {format}.</div> : null}
        </div>
        <details>
          <summary className="small muted" style={{ cursor: "pointer" }}>Sahna JSON</summary>
          <pre style={{ whiteSpace: "pre-wrap", maxHeight: 300, overflow: "auto" }}>{JSON.stringify(scene, null, 2)}</pre>
        </details>
      </div>
      <div className="card"><Preview timeline={timeline} maxHeight={600} /></div>
    </div>
  );
}
