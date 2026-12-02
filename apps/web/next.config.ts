import { join } from 'node:path';
import type { NextConfig } from 'next';
import { legacyRedirects } from '@dej/shared/dist/legacy';

const api = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
/** Na Vercelu běží API přímo ve webu (src/pages/api), lokálně jako samostatný server. */
const embeddedApi = !!process.env.VERCEL;

const config: NextConfig = {
  transpilePackages: ['@dej/shared'],
  poweredByHeader: false,
  outputFileTracingRoot: join(__dirname, '../..'),
  outputFileTracingIncludes: { '/api/**': ['./.api/**', '../../node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/**'] },
  // Optimalizace obrázků Vercelu (/_next/image): jen naše soubory, šířky a kvalita podle @dej/shared image-url.ts
  // (docs/OBRAZKY-RYCHLOST.md). Soubory ve Blob se nemění (nový soubor = nová adresa) → dlouhá mezipaměť.
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '*.public.blob.vercel-storage.com', pathname: '/**' }],
    localPatterns: [{ pathname: '/img/**', search: '' }],
    deviceSizes: [640, 828, 1080, 1200],
    imageSizes: [64, 128, 256, 384, 512],
    qualities: [75],
    formats: ['image/webp'],
    minimumCacheTTL: 2678400,
  },
  // Adresy starého webu www.dejinzerat.cz (začnou platit po přepnutí domény; inzeráty řeší stránka /produkt)
  async redirects() {
    return legacyRedirects().map((r) => ({ source: r.from, destination: r.to, permanent: true }));
  },
  async rewrites() {
    // Veřejný XML export inzerátů: /xml/<klíč>.xml (administrace › XML export)
    if (embeddedApi) return [{ source: '/uploads/:path*', destination: '/api/uploads/:path*' }, { source: '/xml/:file', destination: '/api/export/:file' }];
    return [
      { source: '/api/:path*', destination: `${api}/:path*` },
      { source: '/uploads/:path*', destination: `${api}/uploads/:path*` },
      { source: '/xml/:file', destination: `${api}/export/:file` },
    ];
  },
  async headers() {
    return [{ source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self)' },
    ] }];
  },
};
export default config;
