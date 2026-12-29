import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
export const SUPER_ADMIN_2FA_COOKIE = "pp_sa_2fa";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return NextResponse.json(
        { message: "Your login session has expired. Please sign in again." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = body?.action === "setup" ? "setup" : "verify";

    const backendRes = await fetch(
      `${API_URL}/account/super-admin-2fa/${action}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          action === "setup"
            ? {
                pin: body.pin,
                totpSecret: body.totpSecret,
                totpCode: body.totpCode,
                currentCode: body.currentCode,
              }
            : { code: body.code }
        ),
        cache: "no-store",
      }
    );

    const payload = await backendRes.json().catch(() => ({}));

    if (!backendRes.ok || !payload?.verified || !payload?.token) {
      const msg = Array.isArray(payload?.message)
        ? payload.message.join(" ")
        : payload?.message || "Second-level verification failed.";
      return NextResponse.json(
        { message: msg },
        { status: backendRes.status || 401 }
      );
    }

    const response = NextResponse.json({
      verified: true,
      totpEnabled: Boolean(payload.totpEnabled),
      pinEnabled: Boolean(payload.pinEnabled),
    });

    response.cookies.set(SUPER_ADMIN_2FA_COOKIE, payload.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 8 * 60 * 60, // 8 hours per verified Super Admin session
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || "Unable to complete verification." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ cleared: true });
  response.cookies.set(SUPER_ADMIN_2FA_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
