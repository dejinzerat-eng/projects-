'use client';
import { useState } from 'react';
import { plural } from '@/lib/format';

type Day = { date: string; views: number; phoneReveals: number; emailReveals: number; favorites: number; conversations: number };
type Bucket = Day & { to: string };

const n = (x: number) => new Intl.NumberFormat('cs-CZ').format(x);
const word = (x: number, one: string, few: string, many: string) => (x === 1 ? one : x >= 2 && x <= 4 ? few : many);
const fmt = (d: string, weekday = false) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('cs-CZ', { ...(weekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'numeric', timeZone: 'UTC' });

/** Do 31 dní po dnech, delší období (90 dní) po týdnech – na telefonu by 90 sloupců nešlo trefit prstem. */
export function bucketize(daily: Day[]): { buckets: Bucket[]; weekly: boolean } {
  if (daily.length <= 31) return { buckets: daily.map((d) => ({ ...d, to: d.date })), weekly: false };
  const buckets: Bucket[] = [];
  for (let end = daily.length; end > 0; end -= 7) {
    const part = daily.slice(Math.max(0, end - 7), end);
    const sum = (k: keyof Omit<Day, 'date'>) => part.reduce((a, d) => a + d[k], 0);
    buckets.unshift({ date: part[0].date, to: part.at(-1)!.date, views: sum('views'), phoneReveals: sum('phoneReveals'), emailReveals: sum('emailReveals'), favorites: sum('favorites'), conversations: sum('conversations') });
  }
  return { buckets, weekly: true };
}

const label = (b: Bucket, weekly: boolean) => (weekly ? `${fmt(b.date)} – ${fmt(b.to)}` : fmt(b.date, true));

/** Sloupcový graf zobrazení. Klepnutím na sloupec se pod grafem ukážou čísla toho dne / týdne. */
export function StatsChart({ daily }: { daily: Day[] }) {
  const { buckets, weekly } = bucketize(daily);
  const [sel, setSel] = useState(buckets.length - 1);
  const max = Math.max(1, ...buckets.map((d) => d.views));
  const cur = buckets[Math.min(sel, buckets.length - 1)];
  const mid = buckets[Math.floor((buckets.length - 1) / 2)];

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Zobrazení {weekly ? 'po týdnech' : 'po dnech'}</h2>
        <span className="text-xs text-muted">Klepněte na sloupec</span>
      </div>
      <div className="relative mt-4">
        <span className="absolute -top-1 left-0 text-xs text-muted tabular-nums">{n(max)}</span>
        <div className="flex h-44 items-end gap-[3px] border-b border-line pt-5 sm:gap-1" role="group" aria-label={`Graf zobrazení ${weekly ? 'po týdnech' : 'po dnech'}`}>
          {buckets.map((d, i) => (
            <button
              key={d.date} type="button" onClick={() => setSel(i)}
              aria-pressed={i === sel} aria-label={`${label(d, weekly)}: ${plural(d.views, 'zobrazení', 'zobrazení', 'zobrazení')}`}
              className="group flex h-full min-w-0 flex-1 items-end rounded-t-md focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span
                className={`block w-full rounded-t-md transition-colors ${i === sel ? 'bg-brand' : 'bg-brand/45 group-hover:bg-brand/70'}`}
                style={{ height: `${(d.views / max) * 100}%`, minHeight: 3 }}
              />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-muted">
          <span>{fmt(buckets[0].date)}</span>
          {buckets.length > 4 && <span>{fmt(mid.date)}</span>}
          <span>{fmt(buckets.at(-1)!.to)}</span>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-surface-2 px-4 py-3" aria-live="polite" data-chart-detail>
        <div className="font-semibold">{label(cur, weekly)}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
          <span><b className="tabular-nums">{n(cur.views)}</b> {word(cur.views, 'zobrazení', 'zobrazení', 'zobrazení')}</span>
          <span><b className="tabular-nums">{n(cur.phoneReveals)}</b>× telefon</span>
          <span><b className="tabular-nums">{n(cur.emailReveals)}</b>× e-mail</span>
          <span><b className="tabular-nums">{n(cur.favorites)}</b> {word(cur.favorites, 'uložení', 'uložení', 'uložení')}</span>
          <span><b className="tabular-nums">{n(cur.conversations)}</b> {word(cur.conversations, 'nový zájemce', 'noví zájemci', 'nových zájemců')}</span>
        </div>
      </div>
    </div>
  );
}
