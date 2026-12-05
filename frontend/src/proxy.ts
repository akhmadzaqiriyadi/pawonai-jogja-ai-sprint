import { NextResponse, type NextRequest } from "next/server";

const AUTH_COOKIE = "pawon_token";

export function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const { pathname } = request.nextUrl;

  // Forward cookie token automatically as Authorization Bearer on reverse-proxied API routes
  if (pathname.startsWith("/api/v1/pawon/")) {
    const requestHeaders = new Headers(request.headers);
    if (token && !requestHeaders.has("authorization")) {
      requestHeaders.set("authorization", `Bearer ${token}`);
    }
    requestHeaders.set("x-pawon-proxy", "nextjs-proxy");

    const res = NextResponse.next({
      request: { headers: requestHeaders },
    });
    res.headers.set("x-pawon-proxy", "nextjs-proxy");
    return res;
  }

  const res = NextResponse.next();
  res.headers.set("x-content-type-options", "nosniff");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("x-pawon-auth", token ? "authenticated" : "anonymous");
  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js).*)",
  ],
};
