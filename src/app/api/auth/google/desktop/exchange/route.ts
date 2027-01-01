import { NextResponse } from "next/server";
import { findUserById, resolveUserActivePlan } from "@/server/db/database";
import { createAccessToken, createRefreshToken, REFRESH_COOKIE, refreshCookieOptions, verifyDesktopExchangeCode } from "@/server/auth/jwt";
import { isVerifiedDesignatedAdmin } from "@/server/auth/authorization";
import { enforceRateLimit } from "@/server/auth/rate-limit";

export async function POST(req: Request) {
  try {
    const rateLimitError = await enforceRateLimit(req, null, {
      limit: 20,
      windowMs: 60 * 1000,
      keyPrefix: "auth-desktop-exchange",
    });
    if (rateLimitError) return rateLimitError;

    const body = await req.json().catch(() => null) as { code?: unknown; state?: unknown } | null;
    const code = typeof body?.code === "string" ? body.code : "";
    const state = typeof body?.state === "string" ? body.state : "";
    if (!code || !state) {
      return NextResponse.json({ success: false, error: "Desktop login data is missing." }, { status: 400 });
    }

    const userId = await verifyDesktopExchangeCode(code, state);
    const user = await findUserById(userId);
    if (!user) {
      return NextResponse.json({ success: false, error: "User not found." }, { status: 401 });
    }
    if (user.status && user.status !== "active") {
      return NextResponse.json({ success: false, error: "This account is not active." }, { status: 403 });
    }

    const accessToken = await createAccessToken(userId);
    const refreshToken = await createRefreshToken(userId);
    const userPlan = await resolveUserActivePlan(user);
    const response = NextResponse.json({
      success: true,
      accessToken,
      refreshToken,
      user: {
        id: user._id ? String(user._id) : String(user.id),
        name: String(user.name ?? ""),
        email: String(user.email ?? ""),
        role: isVerifiedDesignatedAdmin(user) ? "super_admin" : String(user.role ?? "user"),
        avatarUrl: String(user.avatarUrl ?? ""),
        plan: userPlan,
      },
    });
    response.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    return response;
  } catch {
    return NextResponse.json({ success: false, error: "Desktop login expired or is invalid." }, { status: 401 });
  }
}
