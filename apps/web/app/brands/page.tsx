import Link from "next/link";
import { db } from "@/lib/server";
import { NewBrand } from "@/components/BrandForm";

export const dynamic = "force-dynamic";

export default async function Brands() {
  const s = await db();
  const [brands, projects, assets] = await Promise.all([s.list("brands"), s.list("projects"), s.list("assets")]);
  brands.sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <div className="head">
        <div>
          <h1>Brand Memory</h1>
          <p className="sub">AI har videoda shu profilga amal qiladi: ranglar, shrift, diktor, telefonlar va faqat tasdiqlangan faktlar.</p>
        </div>
        <NewBrand />
      </div>
      <div className="grid g3">
        {brands.map((b) => {
          const filled = [b.logoAssetId, b.phones.length, b.approvedFacts.length, b.visualStandards, b.intro || b.outro].filter(Boolean).length;
          return (
            <Link key={b.id} href={`/brands/${b.id}`} className="card" style={{ display: "block" }}>
              <div className="row between">
                <h2 style={{ margin: 0 }}>{b.name}</h2>
                <div className="row" style={{ gap: 4 }}>
                  {[b.colors.primary, b.colors.accent, ...b.colors.background].slice(0, 4).map((c, i) => <span key={i} style={{ width: 16, height: 16, borderRadius: 5, background: c, border: "1px solid var(--line)" }} />)}
                </div>
              </div>
              <div className="small muted" style={{ marginTop: 8 }}>
                {projects.filter((p) => p.brandId === b.id).length} loyiha · {assets.filter((a) => a.brandId === b.id).length} media · {b.approvedFacts.length} fakt
              </div>
              <div className="bar" style={{ marginTop: 10 }}><span style={{ width: `${(filled / 5) * 100}%` }} /></div>
              <div className="small muted" style={{ marginTop: 4 }}>profil to‘liqligi {filled}/5</div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
