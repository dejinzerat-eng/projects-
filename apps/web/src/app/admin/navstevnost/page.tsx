import Link from 'next/link';
import { ExternalLink, Eye, Footprints, Layers, Search, Smartphone } from 'lucide-react';
import { LinkPending } from '@/components/admin/link-pending';
import { TrafficChart } from '@/components/admin/traffic-chart';
import { api } from '@/lib/api';
import { access, NoAccess } from '../_access';

export const metadata = { title: 'Návštěvnost', robots: { index: false } };

/** Odpověď GET /admin/traffic – viz apps/api/src/stats/traffic.ts a docs/NAVSTEVNOST.md */
interface Item { key: string; label: string; views: number; visits: number; href?: string }
interface Report {
  days: number; from: string; to: string;
  totals: { views: number; visits: number; viewsPerVisit: number | null };
  previous: { from: string; to: string; views: number; visits: number };
  daily: { date: string; views: number; visits: number }[];
  channels: Item[]; sources: Item[]; referrers: Item[]; campaigns: Item[]; landings: Item[];
  pages: Item[]; sections: Item[]; devices: Item[]; os: Item[]; browsers: Item[]; regions: Item[];
  trackingSince: string | null;
}

const PERIODS = [[1, 'Dnes'], [7, '7 dní'], [30, '30 dní'], [90, '90 dní'], [365, 'Rok']] as const;
const n = (x: number) => new Intl.NumberFormat('cs-CZ').format(x);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Změna oproti stejně dlouhému předchozímu období („+12 %“). */
function Change({ now, before }: { now: number; before: number }) {
  if (!before) return <span className="text-muted">předtím bez dat</span>;
  const d = Math.round(((now - before) / before) * 100);
  const cls = d > 0 ? 'text-brand' : d < 0 ? 'text-danger' : 'text-muted';
  return <span className={`font-semibold ${cls}`}>{d > 0 ? '+' : ''}{d} % <span className="font-normal text-muted">oproti předtím ({n(before)})</span></span>;
}

/** Seznam s vodorovnými pruhy. `by` = které číslo se porovnává (návštěvy u zdrojů, zobrazení u stránek). */
function BarList({ title, hint, items, by, empty = 'Zatím žádná data.' }: { title: string; hint?: string; items: Item[]; by: 'visits' | 'views'; empty?: string }) {
  const total = items.reduce((a, i) => a + i[by], 0);
  const max = Math.max(1, ...items.map((i) => i[by]));
  return (
    <section className="card p-5" aria-label={title}>
      <h2 className="text-lg font-bold">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      {items.length === 0 ? <p className="mt-3 text-muted">{empty}</p> : (
        <ul className="mt-3 space-y-1.5">
          {items.map((i) => {
            const text = <span className="relative block truncate">{i.label}</span>;
            return (
              <li key={i.key} className="grid grid-cols-[1fr_auto] items-center gap-3 text-[15px]">
                <span className="relative min-w-0 overflow-hidden rounded-lg px-2.5 py-2">
                  <span aria-hidden className="absolute inset-y-0 left-0 rounded-lg bg-brand/12" style={{ width: `${(i[by] / max) * 100}%` }} />
                  {i.href
                    ? <a href={i.href} target="_blank" rel="noopener" className="relative flex items-center gap-1.5 hover:underline" title={i.key}><span className="truncate">{i.label}</span><ExternalLink aria-hidden className="size-3.5 shrink-0 text-muted" /></a>
                    : text}
                </span>
                <span className="text-right tabular-nums"><b>{n(i[by])}</b> <span className="inline-block w-11 text-sm text-muted">{pct(i[by], total)} %</span></span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const { ok } = await access('stats.read');
  if (!ok) return <NoAccess />;
  const dny = (await searchParams).dny;
  const r = await api<Report>(`/admin/traffic?dny=${typeof dny === 'string' ? encodeURIComponent(dny) : '30'}`);
  const search = r.channels.find((c) => c.key === 'search')?.visits ?? 0;
  const mobile = r.devices.filter((d) => d.key !== 'desktop').reduce((a, d) => a + d.views, 0);
  const deviceViews = r.devices.reduce((a, d) => a + d.views, 0);
  const tiles = [
    { label: 'Návštěvy', Icon: Footprints, value: n(r.totals.visits), sub: <Change now={r.totals.visits} before={r.previous.visits} /> },
    { label: 'Zobrazení stránek', Icon: Eye, value: n(r.totals.views), sub: <Change now={r.totals.views} before={r.previous.views} /> },
    { label: 'Stránek na návštěvu', Icon: Layers, value: r.totals.viewsPerVisit != null ? String(r.totals.viewsPerVisit).replace('.', ',') : '–', sub: <span className="text-muted">kolik toho lidé projdou</span> },
    { label: 'Z vyhledávačů', Icon: Search, value: `${pct(search, r.totals.visits)} %`, sub: <span className="text-muted">{n(search)} návštěv z Googlu, Seznamu…</span> },
    { label: 'Z mobilu a tabletu', Icon: Smartphone, value: `${pct(mobile, deviceViews)} %`, sub: <span className="text-muted">zobrazení stránek</span> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-3xl font-bold">Návštěvnost</h1>
          <p className="mt-1 text-[15px] text-muted">{r.days === 1 ? `Dnes (${date(r.to)})` : `${date(r.from)} – ${date(r.to)}`} · návštěvníci veřejných stránek webu</p>
        </div>
        <nav aria-label="Období" className="flex flex-wrap gap-1.5">
          {PERIODS.map(([v, l]) => (
            <Link key={v} href={`/admin/navstevnost?dny=${v}`} scroll={false} aria-current={r.days === v ? 'page' : undefined} className={`chip ${r.days === v ? 'chip-active' : ''}`}>
              {l}<LinkPending label="Načítám návštěvnost…" />
            </Link>
          ))}
        </nav>
      </div>

      {!r.trackingSince && (
        <div className="card border-brand/40 bg-brand/5 p-5 text-[15px]">
          <b>Měření právě začalo.</b> Čísla se tu ukážou, jakmile web navštíví první lidé (počítají se jen návštěvy ostrého webu www.dejinzerat.cz, ne vaše vlastní, když jste přihlášený jako administrátor).
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        {tiles.map(({ label, Icon, value, sub }) => (
          <div key={label} className="card p-4" data-stat={label}>
            <div className="flex items-center gap-1.5 text-sm text-muted"><Icon className="size-4 shrink-0" aria-hidden />{label}</div>
            <div className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{value}</div>
            <div className="mt-0.5 text-[13px] leading-snug">{sub}</div>
          </div>
        ))}
      </div>

      <TrafficChart key={r.days} daily={r.daily} />

      <h2 className="pt-2 text-xl font-bold">Odkud přišli</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title="Druh zdroje" hint="Počet návštěv podle toho, jak se lidé na web dostali." items={r.channels} by="visits" />
        <BarList title="Zdroje" hint="Google, Seznam, Facebook, cizí weby…" items={r.sources} by="visits" />
        <BarList title="Odkazující weby" hint="Domény, ze kterých lidé klikli na odkaz na DEJINZERAT.cz." items={r.referrers} by="visits" empty="Zatím nikdo nepřišel přes odkaz z jiného webu." />
        <BarList title="Vstupní stránky" hint="Na které stránce lidé na web vstoupili." items={r.landings} by="visits" />
        {r.campaigns.length > 0 && <BarList title="Kampaně (utm_campaign)" hint="Odkazy s označením kampaně, např. z newsletteru nebo reklamy." items={r.campaigns} by="visits" />}
      </div>

      <h2 className="pt-2 text-xl font-bold">Co si prohlížejí</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title="Nejnavštěvovanější stránky" hint="Počet zobrazení. U inzerátů je místo adresy název." items={r.pages} by="views" />
        <BarList title="Části webu" hint="Počet zobrazení podle druhu stránky." items={r.sections} by="views" />
      </div>

      <h2 className="pt-2 text-xl font-bold">Na čem a odkud z Česka</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <BarList title="Zařízení" items={r.devices} by="views" />
        <BarList title="Kraje" hint="Přibližně podle internetového připojení (u mobilních sítí může být nepřesné)." items={r.regions} by="views" />
        <BarList title="Operační systém" items={r.os} by="views" />
        <BarList title="Prohlížeč" items={r.browsers} by="views" />
      </div>

      <div className="card space-y-2 p-5 text-[15px] text-ink-2">
        <h2 className="text-lg font-bold text-ink">Jak se to počítá</h2>
        <p><b>Návštěva</b> = příchod na web zvenku (z Googlu, z odkazu, ze záložky). Když člověk potom proklikne další stránky, je to pořád jedna návštěva, ale víc <b>zobrazení stránek</b>.</p>
        <p>Měří se bez cookies a bez ukládání IP adres – ukládají se jen denní součty, nikdo konkrétní se z nich poznat nedá. Proto se počítají všichni návštěvníci, i ti, kteří v cookie liště nic nepovolili. Nepočítají se roboti vyhledávačů, náhledy webu ani přihlášení členové týmu. Administrace, „Můj účet“ a zprávy se neměří.</p>
        <p>Měříme od {r.trackingSince ? date(r.trackingSince) : 'dneška'}. Starší data a podrobnější rozbory najdete v Google Analytics (jen návštěvníci, kteří povolili cookies) a v Ahrefs Web Analytics.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <a href="https://analytics.google.com/" target="_blank" rel="noopener" className="btn btn-outline">Google Analytics <ExternalLink className="size-4" aria-hidden /></a>
          <a href="https://app.ahrefs.com/web-analytics" target="_blank" rel="noopener" className="btn btn-outline">Ahrefs Web Analytics <ExternalLink className="size-4" aria-hidden /></a>
        </div>
      </div>
    </div>
  );
}
