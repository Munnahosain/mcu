import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

const appVersion = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }).version;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: appVersion },
  output: process.env.VERCEL ? undefined : 'standalone',
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: '*.googleusercontent.com' },
    ],
  },
  serverExternalPackages: ['@resvg/resvg-js'],
  // The EPS renderer is spawned by path, so file tracing has to be told to ship it.
  outputFileTracingIncludes: {
    '/api/generate': ['./bin/eps-render/**'],
    '/api/generate-prompt': ['./bin/eps-render/**'],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
  },
  async headers() {
    return [
      {
        // Photo Studio web build: same caching rules as above.
        source: '/photo-studio/:path((?!index\\.html).+)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/photo-studio/index.html',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
      {
        // Map Studio web build: hashed assets never change, index.html must revalidate.
        source: '/map-studio/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/map-studio/index.html',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
      {
        // VectorCraft web build: hashed .js/.wasm files never change, index.html must revalidate.
        source: '/vectorcraft/:path((?!index\\.html).+)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/vectorcraft/index.html',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ];
  },
};

export default nextConfig;
