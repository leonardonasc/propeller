import { NextRequest, NextResponse } from "next/server";
import {
  REQUEST_USER_CONTEXT_HEADER,
  requestUserAuthorizationSchema,
  requestUserContextSchema,
} from "./app/src/schemas/request-user-context";

const MAX_USER_CONTEXT_HEADER_LENGTH = 4096;

export async function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(REQUEST_USER_CONTEXT_HEADER);

  const { pathname } = request.nextUrl;
  const protectedRoutes = ["/dashboard", "/projects", "/profile", "/settings", "/account", "/admin", "/notifications"];
  const isProtectedRoute = protectedRoutes.some((route) => pathname.startsWith(route));
  const sessionCookie = request.cookies.get("better-auth.session_token")
    ?? request.cookies.get("__Secure-better-auth.session_token");

  if (isProtectedRoute && !sessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // The public landing remains available to everyone, even when signed in or banned.
  if (pathname !== "/banned" && sessionCookie) {
    const apiUrl = process.env.API_URL;
    if (apiUrl) {
      try {
        const response = await fetch(`${apiUrl}/users/me`, {
          headers: { cookie: request.headers.get("cookie") ?? "" },
          cache: "no-store",
        });
        if (response.ok) {
          const userResponse: unknown = await response.json();
          const authorizationResult = requestUserAuthorizationSchema.safeParse(userResponse);
          if (authorizationResult.success) {
            const user = authorizationResult.data;
            if (pathname !== "/" && pathname.startsWith("/admin") && user.role !== "admin") {
              return NextResponse.redirect(new URL("/dashboard", request.url));
            }
            if (user.isDeactivated) {
              return NextResponse.redirect(new URL("/banned?disabled=1", request.url));
            }
            const bannedUntil = user.bannedUntil ? new Date(user.bannedUntil) : null;
            const isBanActive = user.isBanned && (!bannedUntil || bannedUntil.getTime() > Date.now());
            if (pathname !== "/" && isBanActive) {
              const banUrl = new URL("/banned", request.url);
              if (bannedUntil) banUrl.searchParams.set("until", bannedUntil.toISOString());
              return NextResponse.redirect(banUrl);
            }
          } else if (pathname.startsWith("/admin")) {
            return NextResponse.redirect(new URL("/dashboard", request.url));
          }

          const userResult = requestUserContextSchema.safeParse(userResponse);
          if (userResult.success) {
            const serializedContext = encodeURIComponent(JSON.stringify(userResult.data));
            if (serializedContext.length <= MAX_USER_CONTEXT_HEADER_LENGTH) {
              requestHeaders.set(REQUEST_USER_CONTEXT_HEADER, serializedContext);
            }
          }
        }
      } catch {
        // Keep navigation available while the API is temporarily unreachable.
      }
    }
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api).*)"],
};
