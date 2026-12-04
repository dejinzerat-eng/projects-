import Link from 'next/link';
import { Eye, Heart, MessageCircle, Phone } from 'lucide-react';
import { LinkPending } from '@/components/admin/link-pending';
import { StatsChart } from '@/components/stats-chart';
import { authApi } from '@/lib/api';
import { listingUrl, plural, price, STATUS_LABEL } from '@/lib/format';
import { thumbImg } from '@/lib/img';

export const metadata = { title: 'Statistiky', robots: { index: false } };

/** Odpověď GET /me/stats – viz apps/api/src/stats/seller-stats.ts a docs/STATISTIKY-PRODEJCE.md */
interface Stats {
  days: number; from: string; to: string;
  totals: { listings: number; active: number; views: number; favorites: number; conversations: number };
  period: { views: number; phoneReveals: number; emailReveals: number; favorites: number; conversations: number };
  daily: { date: string; views: number; phoneReveals: number; emailReveals: number; favorites: number; conversations: number }[];
  listings: {
    id: string; slug: string; title: string; status: string; image: string | null; price: number | null; priceNegotiable: boolean; currency: string;
    views: number; favorites: number; conversations: number;
    periodViews: number; periodPhoneReveals: number; periodEmailReveals: number; periodFavorites: number; periodConversations: number;
  }[];
  trackingSince: string | null;
}

const PERIODS = [[7, '7 dní'], [30, '30 dní'], [90, '90 dní']] as const;
const n = (x: number) => new Intl.NumberFormat('cs-CZ').format(x);
const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Page({ searchParams }: Props) {
  const dny = (await searchParams).dny;
  const q = typeof dny === 'string' ? encodeURIComponent(dny) : '30';
  const s = await authApi<Stats>(`/me/stats?dny=${q}`, `/muj-ucet/statistiky?dny=${q}`);
  const contacts = s.period.phoneReveals + s.period.emailReveals;
  const tiles = [
    { label: 'Zobrazení inzerátů', value: s.period.views, Icon: Eye, sub: `celkem ${n(s.totals.views)}` },
    { label: 'Zobrazení kontaktu', value: contacts, Icon: Phone, sub: `telefon ${n(s.period.phoneReveals)} · e-mail ${n(s.period.emailReveals)}` },
    { label: 'Uložení do oblíbených', value: s.period.favorites, Icon: Heart, sub: `celkem ${n(s.totals.favorites)}` },
    { label: 'Noví zájemci ve zprávách', value: s.period.conversations, Icon: MessageCircle, sub: `celkem ${n(s.totals.conversations)}` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-3xl font-bold">Statistiky</h1>
          <p className="mt-1 text-muted">Jak si vedou vaše inzeráty za posledních {plural(s.days, 'den', 'dny', 'dní')} ({shortDate(s.from)} – {shortDate(s.to)}).</p>
        </div>
        <nav aria-label="Období" className="flex gap-1.5">
          {PERIODS.map(([v, l]) => (
            <Link key={v} href={`/muj-ucet/statistiky?dny=${v}`} scroll={false} aria-current={s.days === v ? 'page' : undefined} className={`chip ${s.days === v ? 'chip-active' : ''}`}>
              {l}<LinkPending label="Načítám statistiky…" />
            </Link>
          ))}
        </nav>
      </div>

      {s.totals.listings === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-12 text-center">
          <p className="text-muted">Statistiky uvidíte, jakmile vložíte první inzerát.</p>
          <Link href="/pridat" className="btn btn-primary">Vložit první inzerát</Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map(({ label, value, Icon, sub }) => (
              <div key={label} className="card p-4" data-stat={label}>
                <div className="flex items-center gap-1.5 text-sm text-muted"><Icon className="size-4 shrink-0" aria-hidden />{label}</div>
                <div className="mt-1 text-3xl font-bold tracking-tight tabular-nums">{n(value)}</div>
                <div className="text-xs text-muted">{sub}</div>
              </div>
            ))}
          </div>

          <StatsChart key={s.days} daily={s.daily} />

          <div className="card overflow-hidden">
            <h2 className="px-5 pt-5 text-lg font-bold">Podle inzerátů</h2>
            <p className="px-5 text-sm text-muted">Čísla za zvolené období. Za lomítkem celkem za celou dobu inzerátu.</p>
            <ul className="mt-3 divide-y divide-line">
              {s.listings.map((l) => (
                <li key={l.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center md:gap-4" data-listing={l.id}>
                  <Link href={listingUrl(l)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl hover:bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.image ? <img {...thumbImg(l.image, 64)} alt="" loading="lazy" decoding="async" className="h-14 w-[4.5rem] shrink-0 rounded-lg object-cover" /> : <div className="h-14 w-[4.5rem] shrink-0 rounded-lg bg-surface-2" />}
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 font-semibold">{l.title}</div>
                      <div className="text-sm text-muted">
                        {price(l.price, l.priceNegotiable, l.currency)}
                        {l.status !== 'ACTIVE' && <> · {STATUS_LABEL[l.status] ?? l.status}</>}
                      </div>
                    </div>
                  </Link>
                  <dl className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 md:w-[26rem]">
                    <Metric icon={Eye} label="Zobrazení" value={l.periodViews} total={l.views} />
                    <Metric icon={Phone} label="Kontakt" value={l.periodPhoneReveals + l.periodEmailReveals} />
                    <Metric icon={Heart} label="Uložení" value={l.periodFavorites} total={l.favorites} />
                    <Metric icon={MessageCircle} label="Zájemci" value={l.periodConversations} total={l.conversations} />
                  </dl>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-muted">
            {s.trackingSince && <>Denní statistiky evidujeme od {new Date(`${s.trackingSince}T00:00:00Z`).toLocaleDateString('cs-CZ', { timeZone: 'UTC' })}; starší zobrazení jsou jen v celkovém součtu. </>}
            Jeden návštěvník se u inzerátu počítá nejvýš jednou za hodinu, zobrazení kontaktu jednou za den. Vaše vlastní návštěvy se nepočítají.
          </p>
        </>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value, total }: { icon: typeof Eye; label: string; value: number; total?: number }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted"><Icon className="size-3.5 shrink-0" aria-hidden />{label}</dt>
      <dd className="whitespace-nowrap text-base font-semibold tabular-nums">{n(value)}{total != null && <span className="ml-1 text-sm font-normal text-muted">/ {n(total)}</span>}</dd>
    </div>
  );
}
