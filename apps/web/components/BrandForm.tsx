"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Brand } from "@content-factory/store";
import { ActionButton, api } from "./ui";

export function NewBrand() {
  const router = useRouter();
  const [name, setName] = useState("");
  return (
    <div className="row">
      <input className="input" style={{ width: 200 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Yangi brend nomi" />
      <ActionButton disabled={!name.trim()} refresh={false} action={() => api<Brand>("/api/brands", { method: "POST", json: { name } })} onDone={(b) => router.push(`/brands/${(b as Brand).id}`)}>Qo‘shish</ActionButton>
    </div>
  );
}

export function BrandForm({ brand, images, voicelab }: { brand: Brand; images: { id: string; name: string; path: string }[]; voicelab: boolean }) {
  const [b, setB] = useState({
    ...brand,
    bg: brand.colors.background.join(", "),
    phonesT: brand.phones.join("\n"),
    factsT: brand.approvedFacts.join("\n"),
    examplesT: brand.contentExamples.join("\n"),
  });
  const set = (k: string, v: any) => setB({ ...b, [k]: v });
  const color = (k: "primary" | "accent" | "text") => (
    <div className="field">
      <label>{k}</label>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input type="color" value={b.colors[k].slice(0, 7)} onChange={(e) => set("colors", { ...b.colors, [k]: e.target.value.toUpperCase() })} style={{ width: 44, height: 38, padding: 0, border: "none", background: "none" }} />
        <input className="input" value={b.colors[k]} onChange={(e) => set("colors", { ...b.colors, [k]: e.target.value })} />
      </div>
    </div>
  );
  const logo = images.find((i) => i.id === b.logoAssetId);
  return (
    <div className="grid g2">
      <div className="card stack">
        <h2>Vizual identitet</h2>
        <div className="field"><label>Nom</label><input className="input" value={b.name} onChange={(e) => set("name", e.target.value)} /></div>
        <div className="grid g3">{color("primary")}{color("accent")}{color("text")}</div>
        <div className="field"><label>Fon gradienti (1–5 rang, vergul bilan)</label><input className="input" value={b.bg} onChange={(e) => set("bg", e.target.value)} /></div>
        <div className="field"><label>Shrift</label><select value={b.font} onChange={(e) => set("font", e.target.value)}><option>Inter Display</option><option>Montserrat</option></select></div>
        <div className="field"><label>Logotip (Media Library’dagi rasm)</label>
          <select value={b.logoAssetId ?? ""} onChange={(e) => set("logoAssetId", e.target.value || undefined)}><option value="">—</option>{images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
          {logo ? <img src={`/assets/${logo.path}`} alt="logo" style={{ maxHeight: 80, marginTop: 8, background: "#fff1", borderRadius: 8, padding: 6 }} /> : null}
        </div>
        <div className="field"><label>Intro (tavsif/matn)</label><input className="input" value={b.intro ?? ""} onChange={(e) => set("intro", e.target.value)} /></div>
        <div className="field"><label>Outro (tavsif/matn)</label><input className="input" value={b.outro ?? ""} onChange={(e) => set("outro", e.target.value)} /></div>
        <div className="field"><label>Vizual standartlar</label><textarea rows={4} value={b.visualStandards} onChange={(e) => set("visualStandards", e.target.value)} placeholder="Logotip doim yuqori o‘ngda, sarlavhalar katta harfda…" /></div>
      </div>
      <div className="card stack">
        <h2>Ovoz va faktlar</h2>
        <div className="grid g3">
          <div className="field"><label>Diktor</label>
            <select value={b.voice.engine} onChange={(e) => set("voice", { ...b.voice, engine: e.target.value })}>
              <option value="espeak-ng">espeak-ng (oflayn)</option><option value="voicelab">VoiceLab{voicelab ? "" : " (kalit yo‘q)"}</option><option value="none">ovozsiz</option>
            </select></div>
          <div className="field"><label>Voice ID</label><input className="input" value={b.voice.voiceId ?? ""} onChange={(e) => set("voice", { ...b.voice, voiceId: e.target.value })} /></div>
          <div className="field"><label>Tezlik</label><input className="input" type="number" value={b.voice.speed} onChange={(e) => set("voice", { ...b.voice, speed: Number(e.target.value) })} /></div>
        </div>
        <div className="field"><label>Telefon raqamlari (har qatorda bittadan) — AI faqat shularni ishlatadi</label><textarea rows={3} value={b.phonesT} onChange={(e) => set("phonesT", e.target.value)} /></div>
        <div className="field"><label>Tasdiqlangan faktlar (har qatorda bittadan) — AI brend haqida faqat shularni aytadi</label><textarea rows={6} value={b.factsT} onChange={(e) => set("factsT", e.target.value)} /></div>
        <div className="field"><label>Kontent namunalari (havola yoki tavsif)</label><textarea rows={4} value={b.examplesT} onChange={(e) => set("examplesT", e.target.value)} /></div>
        <ActionButton className="btn primary" action={() => api(`/api/brands/${brand.id}`, {
          method: "PUT",
          json: {
            name: b.name, font: b.font, intro: b.intro, outro: b.outro, logoAssetId: b.logoAssetId, voice: b.voice,
            visualStandards: b.visualStandards,
            colors: { ...b.colors, background: b.bg.split(",").map((x) => x.trim()).filter(Boolean) },
            phones: b.phonesT, approvedFacts: b.factsT, contentExamples: b.examplesT,
          },
        })}>Saqlash</ActionButton>
      </div>
    </div>
  );
}
