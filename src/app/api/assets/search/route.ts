import { NextResponse } from "next/server";
import { ASSET_KINDS, type AssetKind } from "@/lib/free-assets";
import { getAuthenticatedUserId } from "@/server/auth/request-auth";
import { enforceRateLimit } from "@/server/auth/rate-limit";
import { searchFreeAssets } from "@/server/services/free-assets";

export const maxDuration = 30;

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId(req);
  if (!userId) return NextResponse.json({ success: false, error: "Please sign in to search." }, { status: 401 });
  const limited = await enforceRateLimit(req, userId, { limit: 30, keyPrefix: "assets" });
  if (limited) return limited;

  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const kind = params.get("kind") as AssetKind;
  if (!q || !ASSET_KINDS.includes(kind)) return NextResponse.json({ success: false, error: "Type something to search for." }, { status: 400 });
  const page = Math.min(20, Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1));

  return NextResponse.json({ success: true, data: await searchFreeAssets({ q, kind, page, credit: params.get("credit") === "1" }) });
}
