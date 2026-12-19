import { NextResponse, type NextRequest } from "next/server";
import { sessionToken } from "./lib/auth";

/**
 * Single-team password gate. Set CF_ADMIN_PASSWORD in .env to enable.
 * Without it the app runs open (development) and shows a warning banner.
 */

export async function middleware(req: NextRequest) {
  const pw = process.env.CF_ADMIN_PASSWORD;
  if (!pw) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/login") || pathname.startsWith("/api/auth") || pathname.startsWith("/_next") || pathname.startsWith("/fonts")) {
    return NextResponse.next();
  }
  const cookie = req.cookies.get("cf_session")?.value;
  if (cookie && cookie === (await sessionToken(pw))) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "kirish talab qilinadi" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!favicon.ico).*)"] };
