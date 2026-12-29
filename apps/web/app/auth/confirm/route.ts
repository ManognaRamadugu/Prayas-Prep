
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as
    | "signup"
    | "invite"
    | "magiclink"
    | "recovery"
    | "email_change"
    | "email"
    | null;
  const next = searchParams.get("next") || "/reset-password";

  const safeNext =
    next.startsWith("/") && !next.startsWith("//")
      ? next
      : "/reset-password";

  if (!code && !(tokenHash && type)) {
    return NextResponse.redirect(
      new URL("/login?error=missing_recovery_code", origin)
    );
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        console.error("Auth code exchange failed:", error.message);
        return NextResponse.redirect(
          new URL("/login?error=invalid_or_expired_link", origin)
        );
      }
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type,
      });
      if (error) {
        console.error("Auth OTP verification failed:", error.message);
        return NextResponse.redirect(
          new URL("/login?error=invalid_or_expired_link", origin)
        );
      }
    }

    return NextResponse.redirect(new URL(safeNext, origin));
  } catch (error) {
    console.error("Password recovery callback failed:", error);

    return NextResponse.redirect(
      new URL("/login?error=password_reset_failed", origin)
    );
  }
}
