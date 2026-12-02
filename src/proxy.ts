import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicPath =
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/icon" ||
    pathname === "/apple-icon" ||
    pathname.startsWith("/api/ingest/") ||
    pathname === "/api/sync/employee-hours" ||
    pathname === "/api/sync/inventory" ||
    pathname === "/api/passkey/login/options" ||
    pathname === "/api/passkey/login/verify";

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session && !publicPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    if (pathname !== "/") {
      url.searchParams.set("from", pathname);
    }
    return NextResponse.redirect(url);
  }

  // Presentation mode never navigates into existing real-data screens or APIs.
  if (session && request.cookies.get("chilakil-presentation")?.value === "1") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Presentation mode: exit to use live actions." }, { status: 403 });
    }
    if (pathname !== "/concepto-2") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return NextResponse.json({ error: "Presentation mode is read-only." }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/concepto-2", request.url));
    }
  }

  if (session && pathname === "/login") {
    return NextResponse.redirect(new URL(request.nextUrl.searchParams.get("from") === "/concepto-2" ? "/concepto-2" : "/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
