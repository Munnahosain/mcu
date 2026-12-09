import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RELEASE_API = 'https://api.github.com/repos/Munnahosain/mcu/releases/latest';
const ALLOWED_ASSET = /^(?:latest\.yml|MCUSTOCK-AI-Setup-[\d.]+\.exe(?:\.blockmap)?)$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ asset: string }> }) {
  try {
    const { asset } = await params;
    if (!ALLOWED_ASSET.test(asset) || asset.includes('..')) {
      return NextResponse.json({ error: 'Update asset was not found.' }, { status: 404 });
    }

    const apiHeaders: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (process.env.GITHUB_TOKEN) apiHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

    const releaseResponse = await fetch(RELEASE_API, { headers: apiHeaders, cache: 'no-store' });
    if (!releaseResponse.ok) return NextResponse.json({ error: 'The latest desktop release is unavailable.' }, { status: 502 });
    const release = await releaseResponse.json() as { assets?: Array<{ name?: string; url?: string }> };
    const releaseAsset = release.assets?.find((item) => item.name === asset);
    if (!releaseAsset?.url) return NextResponse.json({ error: 'The latest release does not include this updater file.' }, { status: 404 });

    const assetHeaders: Record<string, string> = { Accept: 'application/octet-stream' };
    if (process.env.GITHUB_TOKEN) assetHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const assetResponse = await fetch(releaseAsset.url, { headers: assetHeaders, cache: 'no-store', redirect: 'manual' });
    const signedUrl = assetResponse.headers.get('location');
    if (assetResponse.status >= 300 && assetResponse.status < 400 && signedUrl) {
      const redirectUrl = new URL(signedUrl);
      if (redirectUrl.protocol !== 'https:') return NextResponse.json({ error: 'Invalid release download location.' }, { status: 502 });
      return NextResponse.redirect(redirectUrl, 302);
    }
    if (!assetResponse.ok || !assetResponse.body || asset.toLowerCase() !== 'latest.yml') {
      return NextResponse.json({ error: 'The desktop update file could not be downloaded.' }, { status: 502 });
    }

    const headers = new Headers({
      'Cache-Control': 'no-store, max-age=0',
      'Content-Type': asset.toLowerCase() === 'latest.yml' ? 'text/yaml; charset=utf-8' : 'application/octet-stream',
    });
    const length = assetResponse.headers.get('content-length');
    if (length) headers.set('Content-Length', length);
    return new Response(assetResponse.body, { status: assetResponse.status, headers });
  } catch {
    return NextResponse.json({ error: 'Could not retrieve the desktop update.' }, { status: 502 });
  }
}
