import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, AUTH_TOKEN } from "@/lib/auth";

const PROTECTED_PREFIXES = ["/monitoring", "/spprb", "/produksi", "/distribusi", "/koran", "/pesanan", "/penerimaan", "/integrasi"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Izinkan aset publik, Next internal, auth API, dan direct Excel export
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/export/excel") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.json" ||
    /\.(png|jpg|jpeg|svg|ico|webp|css|js)$/i.test(pathname)
  ) {
    return NextResponse.next();
  }

  const isLoggedIn = request.cookies.get(AUTH_COOKIE)?.value === AUTH_TOKEN;

  if (pathname === "/login") {
    if (isLoggedIn) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  const isProtected = pathname === "/" || PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  if (isProtected && !isLoggedIn) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
