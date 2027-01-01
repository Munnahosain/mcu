import { NextResponse } from "next/server";
import { createDesktopExchangeCode, REFRESH_COOKIE, verifyRefreshToken } from "@/server/auth/jwt";
import { enforceRateLimit } from "@/server/auth/rate-limit";

export async function POST(req: Request) {
  try {
    const rateLimitError = await enforceRateLimit(req, null, {
      limit: 20,
      windowMs: 60 * 1000,
      keyPrefix: "auth-desktop-issue",
    });
    if (rateLimitError) return rateLimitError;

    const body = await req.json().catch(() => null) as { state?: unknown } | null;
    const state = typeof body?.state === "string" ? body.state : "";
    if (!state || state.length < 16 || state.length > 128) {
      return NextResponse.json({ success: false, error: "Invalid desktop login state." }, { status: 400 });
    }

    const refreshToken = req.headers.get("cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${REFRESH_COOKIE}=`))
      ?.slice(`${REFRESH_COOKIE}=`.length);
    if (!refreshToken) {
      return NextResponse.json({ success: false, error: "Login session missing." }, { status: 401 });
    }

    const userId = await verifyRefreshToken(decodeURIComponent(refreshToken));
    const code = await createDesktopExchangeCode(userId, state);
    return NextResponse.json({ success: true, code });
  } catch {
    return NextResponse.json({ success: false, error: "Could not start desktop login." }, { status: 401 });
  }
}
