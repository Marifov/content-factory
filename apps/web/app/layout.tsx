import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = { title: "CONTENT FACTORY", description: "AI media ishlab chiqarish platformasi" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#070a14" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const open = !process.env.CF_ADMIN_PASSWORD;
  return (
    <html lang="uz">
      <body>
        {open ? (
          <div className="devbanner">
            Parol o‘rnatilmagan (CF_ADMIN_PASSWORD) — platforma himoyasiz. Internetga chiqarishdan oldin .env da parol qo‘ying.
          </div>
        ) : null}
        <div className="shell">
          <aside className="side">
            <div className="brand">
              <span className="brand-dot" />
              CONTENT FACTORY
            </div>
            <Nav />
          </aside>
          <main className="main">{children}</main>
        </div>
      </body>
    </html>
  );
}
