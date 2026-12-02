import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { canOptimizeImage, IMAGE_WIDTHS, optimizedImageUrl, responsiveImage } from '@dej/shared';

// Obrázky ve velikosti podle obrazovky (docs/OBRAZKY-RYCHLOST.md)
const BLOB = 'https://5xtrvswcm7qgs6tv.public.blob.vercel-storage.com/listings/2026-12/abc_t.webp';

describe('obrázky – optimalizace přes /_next/image', () => {
  it('optimalizuje jen naše soubory', () => {
    assert.equal(canOptimizeImage(BLOB), true);
    assert.equal(canOptimizeImage('/img/sezona/logo-vanoce.webp'), true);
    assert.equal(canOptimizeImage('/uploads/listings/a.webp'), false); // lokální vývoj
    assert.equal(canOptimizeImage('https://lh3.googleusercontent.com/a/photo.jpg'), false); // fotka z Google účtu
    assert.equal(canOptimizeImage('http://5xtrvswcm7qgs6tv.public.blob.vercel-storage.com/a.webp'), false);
    assert.equal(canOptimizeImage('https://evil.com/x.public.blob.vercel-storage.com/a.webp'), false);
    assert.equal(canOptimizeImage('https://a.public.blob.vercel-storage.com.evil.com/a.webp'), false);
    assert.equal(canOptimizeImage(`${BLOB}?x=1`), false);
    assert.equal(canOptimizeImage('/img/../secret.webp'), false);
    assert.equal(canOptimizeImage(null), false);
    assert.equal(canOptimizeImage(''), false);
  });

  it('adresa zmenšeniny', () => {
    assert.equal(optimizedImageUrl(BLOB, 384), `/_next/image?url=${encodeURIComponent(BLOB)}&w=384&q=75`);
    assert.equal(optimizedImageUrl('/uploads/a.webp', 384), '/uploads/a.webp');
  });

  it('srcset nenabízí šířky větší než originál (kromě jedné pro plnou velikost)', () => {
    const r = responsiveImage(BLOB, [256, 384, 640, 828], '50vw', 640);
    assert.equal(r.sizes, '50vw');
    assert.deepEqual(r.srcSet!.split(', ').map((x) => x.split(' ')[1]), ['256w', '384w', '640w']);
    assert.ok(r.src.includes('&w=640&'));
    const big = responsiveImage(BLOB, [640, 828, 1080, 1200], '100vw', 1000);
    assert.deepEqual(big.srcSet!.split(', ').map((x) => x.split(' ')[1]), ['640w', '828w', '1080w']);
    const unknown = responsiveImage(BLOB, [640, 828], '100vw');
    assert.deepEqual(unknown.srcSet!.split(', ').map((x) => x.split(' ')[1]), ['640w', '828w']);
  });

  it('malý originál = jediná velikost bez srcset', () => {
    const r = responsiveImage(BLOB, [640, 828], '100vw', 500);
    assert.equal(r.srcSet, undefined);
    assert.ok(r.src.includes('&w=640&'));
  });

  it('cizí obrázek zůstane beze změny', () => {
    assert.deepEqual(responsiveImage('/uploads/a.webp', [256, 384], '50vw', 640), { src: '/uploads/a.webp' });
  });

  it('šířky odpovídají next.config.ts (jinak /_next/image vrátí chybu 400)', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const cfg = readFileSync(join(__dirname, '../../../web/next.config.ts'), 'utf8');
    const nums = (k: string) => (cfg.match(new RegExp(`${k}: \\[([^\\]]*)\\]`))?.[1] ?? '').split(',').map((x) => Number(x.trim())).filter(Boolean);
    const allowed = [...nums('deviceSizes'), ...nums('imageSizes')].sort((a, b) => a - b);
    assert.deepEqual(allowed, [...IMAGE_WIDTHS].sort((a, b) => a - b));
    assert.deepEqual(nums('qualities'), [75]);
  });
});
