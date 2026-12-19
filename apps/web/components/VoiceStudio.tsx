"use client";
import { useState } from "react";
import { ActionButton, api } from "./ui";

export function VoiceStudio({ voicelab, brands }: { voicelab: boolean; brands: { id: string; name: string }[] }) {
  const [v, setV] = useState({ text: "Assalomu alaykum! Bu Content Factory diktori.", engine: "espeak-ng", speed: 145, voiceId: "", language: "uz", brandId: "" });
  const set = (k: string, x: string | number) => setV({ ...v, [k]: x });
  return (
    <div className="card stack">
      <h2>Matndan ovoz</h2>
      <div className="field"><label>Matn</label><textarea rows={5} value={v.text} onChange={(e) => set("text", e.target.value)} /></div>
      <div className="grid g3">
        <div className="field"><label>Dvigatel</label>
          <select value={v.engine} onChange={(e) => set("engine", e.target.value)}>
            <option value="espeak-ng">espeak-ng (oflayn)</option>
            <option value="voicelab" disabled={!voicelab}>VoiceLab{voicelab ? "" : " — kalit yo‘q"}</option>
          </select></div>
        <div className="field"><label>Til</label><select value={v.language} onChange={(e) => set("language", e.target.value)}><option value="uz">o‘zbek</option><option value="ru">rus</option><option value="en">ingliz</option></select></div>
        {v.engine === "espeak-ng"
          ? <div className="field"><label>Tezlik (so‘z/daq): {v.speed}</label><input type="range" min={90} max={220} value={v.speed} onChange={(e) => set("speed", Number(e.target.value))} style={{ width: "100%" }} /></div>
          : <div className="field"><label>Voice ID</label><input className="input" value={v.voiceId} onChange={(e) => set("voiceId", e.target.value)} placeholder="VOICELAB_VOICE_ID" /></div>}
        <div className="field"><label>Brendga bog‘lash</label><select value={v.brandId} onChange={(e) => set("brandId", e.target.value)}><option value="">—</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
      </div>
      <ActionButton className="btn primary" disabled={!v.text.trim()} action={() => api("/api/jobs", { method: "POST", json: { type: "tts", payload: v } })}>Ovoz yaratish</ActionButton>
      <p className="small muted" style={{ margin: 0 }}>Natija audio fayl bo‘lib saqlanadi; joblogda nutq segmentlari bo‘yicha so‘z vaqtlari ko‘rinadi. Videodagi diktor brend sozlamasidan (Brand Memory → ovoz) olinadi.</p>
    </div>
  );
}
