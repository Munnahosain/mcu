import { NextResponse } from 'next/server';
import { findUserByEmail, hasMongoDbConfig, resolveUserActivePlan, tryDevLogin } from '@/server/db/database';
import { verifyPassword } from '@/server/auth/hash';
import { createAccessToken, createRefreshToken, REFRESH_COOKIE, refreshCookieOptions } from '@/server/auth/jwt';

import { enforceRateLimit } from '@/server/auth/rate-limit';
import { isDevAuthAllowed } from '@/server/auth/secrets';
import { isVerifiedDesignatedAdmin } from '@/server/auth/authorization';

export async function POST(req: Request) {
  try {
    const rateLimitError = await enforceRateLimit(req, null, {
      limit: 15,
      windowMs: 60 * 1000,
      keyPrefix: 'auth-login',
    });
    if (rateLimitError) return rateLimitError;

    const body = await req.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email.trim() || !password) {
      return NextResponse.json(
        { success: false, error: 'Please enter your email and password' },
        { status: 400 }
      );
    }

    const emailLower = email.toLowerCase().trim().slice(0, 254);
    if (!hasMongoDbConfig()) {
      if (!isDevAuthAllowed()) {
        return NextResponse.json({ success: false, error: 'Database not configured.' }, { status: 503 });
      }
      const devUser = await tryDevLogin(emailLower, password);
      if (!devUser) {
        return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 });
      }
      const accessToken = await createAccessToken(devUser.id);
      const refreshToken = await createRefreshToken(devUser.id);
      const response = NextResponse.json({ success: true, user: devUser, accessToken });
      response.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
      return response;
    }

    const user = await findUserByEmail(emailLower);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    const storedPassword = user.password || user.hashed_password || '';
    const isValid = verifyPassword(password, storedPassword);
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    if (user.status && user.status !== 'active') {
      return NextResponse.json({ success: false, error: 'This account is not active.' }, { status: 403 });
    }

    const isConfiguredAdmin = isVerifiedDesignatedAdmin(user);
    const userRole = isConfiguredAdmin ? 'super_admin' : ((user.role as string) || 'user');
    const userPlan = await resolveUserActivePlan(user);

    const normalizedUser = {
      id: String(user._id ?? user.id),
      name: user.name,
      email: user.email,
      role: userRole,
      avatarUrl: user.avatarUrl || '',
      plan: userPlan,
    };

    const accessToken = await createAccessToken(normalizedUser.id);
    const refreshToken = await createRefreshToken(normalizedUser.id);
    const response = NextResponse.json({ success: true, user: normalizedUser, accessToken });
    response.cookies.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
    return response;
  } catch (error: unknown) {
    console.error('Login error:', error);
    return NextResponse.json(
      { success: false, error: 'Something went wrong during login' },
      { status: 500 }
    );
  }
}
