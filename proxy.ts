import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const PUBLIC = ["/login", "/d/", "/portal", "/set-password", "/setup", "/api/auth", "/api/cron", "/api/health", "/manifest.webmanifest", "/sw.js", "/offline.html", "/icon", "/apple-touch-icon.png", "/badge-96.png", "/brand/"];

// Fast cookie check only; every page and action verifies the session again on the server.
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBLIC.some((p) => path.startsWith(p))) return NextResponse.next();
  if (!getSessionCookie(req)) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
