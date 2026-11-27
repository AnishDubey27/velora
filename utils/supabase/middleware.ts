import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || process.env["NEXT_PUBLIC_SUPABASE_URL"];
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];

const STATIC_ASSET_REGEX =
  /\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|woff2?)$/i;

function isExactOrNestedPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isStaticAssetPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    STATIC_ASSET_REGEX.test(pathname)
  );
}

function redirectWithCookies(
  request: NextRequest,
  targetPathname: string,
  sourceResponse?: NextResponse
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = targetPathname;
  url.search = "";

  const redirectResponse = NextResponse.redirect(url);
  if (sourceResponse) {
    sourceResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
  }
  redirectResponse.headers.set("Cache-Control", "private, no-store, max-age=0");
  return redirectResponse;
}

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isStaticAssetPath(pathname)) {
    return NextResponse.next({ request });
  }

  const isLoginRoute = isExactOrNestedPath(pathname, "/login");
  const isPublicAuthRoute =
    isLoginRoute ||
    isExactOrNestedPath(pathname, "/auth") ||
    isExactOrNestedPath(pathname, "/reset-password");
  const isApiRoute = isExactOrNestedPath(pathname, "/api");

  if (!supabaseUrl || !supabaseKey) {
    console.error("[middleware] Missing Supabase URL or publishable key.");
    if (!isPublicAuthRoute && !isApiRoute) {
      return redirectWithCookies(request, "/login");
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Check for an active session with Supabase Auth server
  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError") {
      console.error("[middleware] Failed to verify Supabase user:", error.message);
    }
    user = data?.user ?? null;
  } catch (err) {
    console.error("[middleware] Unexpected error verifying Supabase session:", err);
  }

  // Let API routes run so protected endpoints (e.g. /api/ai, /api/watchlist) return HTTP 401 directly
  if (isApiRoute) {
    return supabaseResponse;
  }

  // Redirect unauthenticated users away from protected routes to /login
  if (!user && !isPublicAuthRoute) {
    return redirectWithCookies(request, "/login", supabaseResponse);
  }

  // Redirect signed-in users away from /login to the app
  if (user && isLoginRoute) {
    return redirectWithCookies(request, "/", supabaseResponse);
  }

  // Prevent browser/bfcache caching of auth-gated HTML pages
  supabaseResponse.headers.set("Cache-Control", "private, no-store, max-age=0");

  return supabaseResponse;
}
