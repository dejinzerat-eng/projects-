'use client';
import { REGION_MAP_VIEWBOX, REGION_SHAPES, regionName } from '@dej/shared';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { plural } from '@/lib/format';

/**
 * Kompaktní klikací mapa 14 krajů ČR. Klik na kraj nastaví filtr `kraj` v URL (stejný jako výběr kraje
 * v panelu filtrů) a zruší obec / polohu; druhý klik na vybraný kraj filtr zruší.
 * Kraje jsou odkazy → fungují i z klávesnice a bez JavaScriptu.
 */
export function RegionMap({ counts }: { counts: { region: string; count: number }[] }) {
  const sp = useSearchParams()!;
  const path = usePathname()!;
  const [hover, setHover] = useState<string | null>(null);
  const selected = sp.get('kraj') ?? '';
  const countOf = new Map(counts.map((c) => [c.region, c.count]));

  const href = (code: string) => {
    const u = new URLSearchParams(sp.toString());
    for (const k of ['kraj', 'mesto', 'lat', 'lng', 'okruh', 'strana', 'chytre', 'rozpoznano']) u.delete(k);
    if (u.get('razeni') === 'distance') u.delete('razeni');
    if (code) u.set('kraj', code);
    const s = u.toString();
    return `${path}${s ? `?${s}` : ''}`;
  };
  const shown = hover ?? (selected || null);
  const info = shown ? `${regionName(shown)}${countOf.has(shown) ? ` · ${plural(countOf.get(shown)!, 'inzerát', 'inzeráty', 'inzerátů')}` : ''}` : 'Klikněte na kraj na mapě';

  return (
    <nav className="card p-3" aria-label="Mapa krajů">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="label mb-0 text-[13px]">Kraj</span>
        {selected && <Link href={href('')} scroll={false} className="text-[13px] font-medium text-brand-ink hover:underline">Celá ČR</Link>}
      </div>
      <svg viewBox={REGION_MAP_VIEWBOX} className="region-map block h-auto w-full" role="group" aria-label="Kraje České republiky" onMouseLeave={() => setHover(null)}>
        {REGION_SHAPES.map((s) => {
          const active = s.code === selected;
          const n = countOf.get(s.code) ?? 0;
          return (
            <Link key={s.code} href={href(active ? '' : s.code)} scroll={false} aria-label={`${regionName(s.code)} (${plural(n, 'inzerát', 'inzeráty', 'inzerátů')})`} aria-current={active ? 'true' : undefined}
              data-active={active || undefined} onMouseEnter={() => setHover(s.code)} onFocus={() => setHover(s.code)} onBlur={() => setHover(null)}>
              <title>{regionName(s.code)}</title>
              <path d={s.d} fillRule="evenodd" />
              {n > 0 && <text x={s.cx} y={s.cy} textAnchor="middle" dominantBaseline="central">{n}</text>}
            </Link>
          );
        })}
      </svg>
      <p className="mt-1.5 truncate text-[13px] text-muted" aria-live="polite">{info}</p>
    </nav>
  );
}
