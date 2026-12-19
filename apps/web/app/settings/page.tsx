import { providerStatus } from "@content-factory/orchestrator";
import { getStore } from "@content-factory/store";
import { checkEspeak } from "@content-factory/render-core/src/audio/voice";
import { LogoutButton } from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const providers = providerStatus();
  const espeak = await checkEspeak();
  return (
    <>
      <div className="head">
        <div>
          <h1>Settings</h1>
          <p className="sub">Kalitlar xavfsizlik uchun faqat serverdagi <code>.env</code> faylida saqlanadi — brauzer orqali kiritilmaydi va ko‘rsatilmaydi.</p>
        </div>
        {process.env.CF_ADMIN_PASSWORD ? <LogoutButton /> : null}
      </div>
      <div className="card tablewrap">
        <h2>Integratsiyalar</h2>
        <table>
          <thead><tr><th>Xizmat</th><th>Vazifa</th><th>Model / sozlama</th><th>Holat</th></tr></thead>
          <tbody>
            {providers.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name}</b></td>
                <td className="small">{p.role}{p.note ? <div className="muted">{p.note}</div> : null}</td>
                <td className="small"><code>{p.model ?? "—"}</code></td>
                <td>
                  {p.configured ? <span className="badge ok">ulangan</span> : <span className="badge">yo‘q</span>}
                  {!p.configured ? <div className="small muted" style={{ marginTop: 4 }}>{p.missing.join(", ")}</div> : null}
                </td>
              </tr>
            ))}
            <tr>
              <td><b>espeak-ng</b></td><td className="small">Oflayn o‘zbekcha diktor (render dvigateli)</td><td className="small"><code>CF_ESPEAK</code></td>
              <td>{espeak ? <span className="badge ok">o‘rnatilgan</span> : <span className="badge err">topilmadi</span>}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Kalitni qanday ulash</h2>
          <ol className="small" style={{ lineHeight: 1.8, paddingLeft: 18 }}>
            <li>Repozitoriya ildizida <code>.env.example</code> faylini <code>.env</code> nomi bilan nusxalang.</li>
            <li>Kerakli kalitlarni yozing (masalan <code>ANTHROPIC_API_KEY=…</code>). Model nomlarini ham o‘sha yerda o‘zgartirish mumkin.</li>
            <li>Web (<code>npm run start:web</code>), worker (<code>npm run worker</code>) va botni qayta ishga tushiring.</li>
            <li>Bu sahifada holat “ulangan” bo‘ladi. Kalit noto‘g‘ri bo‘lsa — xato job logida provayder javobi bilan ko‘rinadi.</li>
          </ol>
        </div>
        <div className="card">
          <h2>Tizim</h2>
          <table><tbody>
            <tr><td>Ma’lumotlar bazasi</td><td><code>{getStore().kind}</code></td></tr>
            <tr><td>Ma’lumotlar papkasi</td><td className="small"><code>{process.env.CF_DATA_DIR}</code></td></tr>
            <tr><td>Kirish paroli</td><td>{process.env.CF_ADMIN_PASSWORD ? <span className="badge ok">o‘rnatilgan</span> : <span className="badge warn">yo‘q</span>}</td></tr>
            <tr><td>Telegram e‘lon kanali</td><td><code>{process.env.TELEGRAM_PUBLISH_CHAT_ID ?? "—"}</code></td></tr>
          </tbody></table>
        </div>
      </div>
    </>
  );
}
