import { NextResponse } from "next/server";
import { AUTH_COOKIE, AUTH_TOKEN, AUTH_USER, verifyCredentials } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { username?: string; password?: string };
    const username = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyCredentials(username, password)) {
      return NextResponse.json({ error: "Email atau kata sandi tidak sesuai" }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true, user: AUTH_USER });
    res.cookies.set(AUTH_COOKIE, AUTH_TOKEN, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 hari
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Permintaan login tidak valid" }, { status: 400 });
  }
}
