import { NextRequest, NextResponse } from "next/server";

const protectedRoots = ["/dashboard", "/analysis", "/records", "/images", "/settings", "/admin"];

export function proxy(request: NextRequest) {
  const isProtected = protectedRoots.some((root) =>
    request.nextUrl.pathname === root || request.nextUrl.pathname.startsWith(`${root}/`),
  );
  if (isProtected && !request.cookies.has("soil_access") && !request.cookies.has("soil_csrf")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/analysis/:path*", "/records/:path*", "/images/:path*", "/settings/:path*", "/admin/:path*"] };
