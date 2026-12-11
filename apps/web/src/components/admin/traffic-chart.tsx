'use client';
import { useState } from 'react';

type Day = { date: string; views: number; visits: number };
type Bucket = Day & { to: string };

const n = (x: number) => new Intl.NumberFormat('cs-CZ').format(x);
const fmt = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'numeric' }) => new Date(`${d}T00:00:00Z`).toLocaleDateString('cs-CZ', { ...o, timeZone: 'UTC' });
const word = (x: number, one: string, few: string, many: string) => (x === 1 ? one : x >= 2 && x <= 4 ? few : many);

/** Do 31 dní po dnech, do 90 dní po týdnech, rok po měsících – na telefonu musí jít sloupec trefit prstem. */
export function bucketizeTraffic(daily: Day[]): { buckets: Bucket[]; unit: 'day' | 'week' | 'month' } {
  if (daily.length <= 31) return { buckets: daily.map((d) => ({ ...d, to: d.date })), unit: 'day' };
  const merge = (part: Day[]): Bucket => ({ date: part[0].date, to: part.at(-1)!.date, views: part.reduce((a, d) => a + d.views, 0), visits: part.reduce((a, d) => a + d.visits, 0) });
  if (daily.length <= 120) {
    const buckets: Bucket[] = [];
    for (let end = daily.length; end > 0; end -= 7) buckets.unshift(merge(daily.slice(Math.max(0, end - 7), end)));
    return { buckets, unit: 'week' };
  }
  const months = new Map<string, Day[]>();
  for (const d of daily) months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
  return { buckets: [...months.values()].map(merge), unit: 'month' };
}

const label = (b: Bucket, unit: 'day' | 'week' | 'month') =>
  unit === 'day' ? fmt(b.date, { weekday: 'long', day: 'numeric', month: 'numeric' }) : unit === 'week' ? `${fmt(b.date)} – ${fmt(b.to)}` : fmt(b.date, { month: 'long', year: 'numeric' });

/** Sloupcový graf: tmavší část = návštěvy, světlejší = zobrazení stránek. Klepnutím na sloupec se ukážou čísla. */
export function TrafficChart({ daily }: { daily: Day[] }) {
  const { buckets, unit } = bucketizeTraffic(daily);
  const [sel, setSel] = useState(buckets.length - 1);
  const max = Math.max(1, ...buckets.map((d) => d.views));
  const cur = buckets[Math.min(sel, buckets.length - 1)];
  const title = unit === 'day' ? 'po dnech' : unit === 'week' ? 'po týdnech' : 'po měsících';
  if (buckets.length === 1) return null; // „Dnes“ – graf s jedním sloupcem nic neřekne, čísla jsou v dlaždicích

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">Vývoj {title}</h2>
        <div className="flex flex-wrap gap-3 text-sm text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-brand" />návštěvy</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm bg-brand/25" />zobrazení stránek</span>
        </div>
      </div>
      <div className="relative mt-4">
        <span className="absolute -top-1 left-0 text-xs text-muted tabular-nums">{n(max)}</span>
        <div className="flex h-48 items-end gap-[3px] border-b border-line pt-5 sm:gap-1" role="group" aria-label={`Graf návštěvnosti ${title}`}>
          {buckets.map((d, i) => (
            <button
              key={d.date} type="button" onClick={() => setSel(i)}
              aria-pressed={i === sel} aria-label={`${label(d, unit)}: ${n(d.visits)} návštěv, ${n(d.views)} zobrazení`}
              className="group relative flex h-full min-w-0 flex-1 items-end rounded-t-md focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className={`absolute inset-x-0 bottom-0 rounded-t-md ${i === sel ? 'bg-brand/35' : 'bg-brand/20 group-hover:bg-brand/30'}`} style={{ height: `${(d.views / max) * 100}%`, minHeight: 3 }} />
              <span className={`relative block w-full rounded-t-md transition-colors ${i === sel ? 'bg-brand' : 'bg-brand/60 group-hover:bg-brand/80'}`} style={{ height: `${(d.visits / max) * 100}%`, minHeight: d.visits ? 3 : 0 }} />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-xs text-muted">
          <span>{fmt(buckets[0].date)}</span>
          <span>{fmt(buckets.at(-1)!.to)}</span>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-surface-2 px-4 py-3" aria-live="polite" data-chart-detail>
        <div className="font-semibold first-letter:uppercase">{label(cur, unit)}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-5 gap-y-1 text-[15px] text-ink-2">
          <span><b className="tabular-nums">{n(cur.visits)}</b> {word(cur.visits, 'návštěva', 'návštěvy', 'návštěv')}</span>
          <span><b className="tabular-nums">{n(cur.views)}</b> zobrazení stránek</span>
        </div>
      </div>
    </div>
  );
}
