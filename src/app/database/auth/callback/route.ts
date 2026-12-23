import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requested = request.nextUrl.searchParams.get("next") || "/database";
  const nextPath =
    requested.startsWith("/") && !requested.startsWith("//") ? requested : "/database";

  if (!code) return NextResponse.redirect(new URL("/database/login?reason=session", request.url));
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/database/login?reason=session", request.url));
    return NextResponse.redirect(new URL(nextPath, request.url));
  } catch {
    return NextResponse.redirect(new URL("/mode?reason=config", request.url));
  }
}
