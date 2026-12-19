"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: { title: string; items: [string, string][] }[] = [
  { title: "Ishlab chiqarish", items: [["/", "Dashboard"], ["/projects", "Loyihalar"], ["/queue", "Production Queue"], ["/assistant", "AI Assistant"]] },
  { title: "Studiyalar", items: [["/studio", "AI Video Studio"], ["/motion", "Motion Studio"], ["/voice", "Voice Studio"]] },
  { title: "Kutubxona", items: [["/media", "Media Library"], ["/brands", "Brand Memory"], ["/templates", "Template Library"]] },
  { title: "Tizim", items: [["/analytics", "Analytics"], ["/settings", "Settings"]] },
];

export function Nav() {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/projects" && path.startsWith("/editor")));
  return (
    <nav className="nav">
      {GROUPS.map((g) => (
        <div key={g.title} style={{ display: "contents" }}>
          <div className="grp">{g.title}</div>
          {g.items.map(([href, label]) => (
            <Link key={href} href={href} className={active(href) ? "active" : ""}>
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
