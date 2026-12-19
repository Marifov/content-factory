import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sessionToken } from "@/lib/auth";

export async function POST(req: Request) {
  const pw = process.env.CF_ADMIN_PASSWORD;
  if (!pw) return NextResponse.json({ ok: true });
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const a = Buffer.from(String(password ?? ""));
  const b = Buffer.from(pw);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return NextResponse.json({ error: "parol noto'g'ri" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("cf_session", await sessionToken(pw), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 14,
  });
  return res;
}
