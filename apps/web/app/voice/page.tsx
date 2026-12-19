import { db } from "@/lib/server";
import { AutoRefresh } from "@/components/ui";
import { VoiceStudio } from "@/components/VoiceStudio";
import { JobList } from "@/components/JobList";

export const dynamic = "force-dynamic";

export default async function VoicePage() {
  const s = await db();
  const [jobs, audios, brands] = await Promise.all([
    s.list("jobs", (j) => j.type === "tts"),
    s.list("assets", (a) => a.kind === "audio"),
    s.list("brands"),
  ]);
  const voicelab = !!(process.env.VOICELAB_TTS_URL && process.env.VOICELAB_API_KEY);
  return (
    <>
      <AutoRefresh active={jobs.some((j) => j.status === "queued" || j.status === "running")} />
      <div className="head">
        <div>
          <h1>Voice Studio</h1>
          <p className="sub">O‘zbekcha diktor. espeak-ng — oflayn, bepul, robotik (sinov uchun). VoiceLab — production ovozi (API kaliti bilan).</p>
        </div>
      </div>
      <div className="grid g2">
        <VoiceStudio voicelab={voicelab} brands={brands.map((b) => ({ id: b.id, name: b.name }))} />
        <div className="card"><h2>TTS joblari</h2><JobList jobs={jobs} /></div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Audio fayllar</h2>
        {audios.length === 0 ? <div className="empty">Hali audio yo‘q</div> : (
          <table><tbody>
            {audios.map((a) => (
              <tr key={a.id}>
                <td style={{ width: "38%" }}><b>{a.name}</b><div className="small muted">{a.source} · {a.durationSec?.toFixed(1) ?? "?"}s</div>{a.prompt ? <div className="small muted">“{a.prompt.slice(0, 120)}”</div> : null}</td>
                <td><audio src={`/assets/${a.path}`} controls preload="none" style={{ width: "100%" }} /><img src={`/api/assets/${a.id}/waveform`} alt="" style={{ width: "100%", height: 40 }} loading="lazy" /></td>
              </tr>
            ))}
          </tbody></table>
        )}
      </div>
    </>
  );
}
