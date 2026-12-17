import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { readSupabaseTestConfig } from "@/lib/supabase/public-config";

const publicDatabasePaths = [
  "/database/login",
  "/database/forgot-password",
  "/database/reset-password",
  "/database/auth/callback"
];

export async function proxy(request: NextRequest) {
  if (publicDatabasePaths.includes(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const config = readSupabaseTestConfig();
  if (!config) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      }
    }
  });

  let data: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"];
  let error: Awaited<ReturnType<typeof supabase.auth.getUser>>["error"];
  try {
    ({ data, error } = await supabase.auth.getUser());
  } catch {
    const unavailable = new URL("/database/login?reason=connection", request.url);
    return NextResponse.redirect(unavailable);
  }
  if (error || !data.user) {
    const login = new URL("/database/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/database/:path*"]
};
