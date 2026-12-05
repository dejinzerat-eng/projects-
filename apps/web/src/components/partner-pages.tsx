import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, Building2, Car, ExternalLink, Gift, House, MapPin, MessageSquare, RefreshCw, Store, Wallet } from 'lucide-react';
import { fitDescription, fitTitle, PARTNER_KINDS, PARTNER_PROMO, promoSpotsLeft, type PartnerKind } from '@dej/shared';
import { api, getMe } from '@/lib/api';
import { plural } from '@/lib/format';
import { social } from '@/lib/seo';
import { Avatar } from './avatar';
import { PartnerApplyForm } from './partner-apply-form';

/**
 * Stránky pro autobazary a realitní kanceláře: přihláška s XML feedem (/pridat-autobazar, /pridat-realitni-kancelar),
 * veřejný seznam firem (/autobazary, /realitni-kancelare) a tlačítko do kategorií. Postup: docs/PRIHLASKA-PARTNERU.md
 */

const KindIcon = ({ kind, className }: { kind: PartnerKind; className?: string }) => (kind === 'AUTO' ? <Car className={className} /> : <House className={className} />);

type PromoState = Record<PartnerKind, { limit: number; years: number; used: number; left: number }>;

/** Kolik míst v zaváděcí akci zbývá (0 = akce se nezobrazuje). Při výpadku API akci raději neukážeme. */
export async function promoLeft(kind: PartnerKind): Promise<number> {
  const s = await api<PromoState>('/partners/promo', { revalidate: 60, auth: false }).catch(() => null);
  return s?.[kind]?.left ?? 0;
}

/**
 * Zaváděcí akce v kategorii: „Prvních 10 autobazarů na 2 roky zdarma“ / „Prvních 10 realitních kanceláří – prémiový účet
 * na 2 roky zdarma“ s počtem volných míst. Po obsazení všech míst se sama skryje. docs/PRIHLASKA-PARTNERU.md
 */
export async function PartnerPromoStrip({ kind }: { kind: PartnerKind }) {
  const left = await promoLeft(kind);
  if (!left) return null;
  const k = PARTNER_KINDS[kind];
  return (
    <Link href={k.applyPath} className="group mt-3 flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-4 py-2.5 text-sm text-ink transition-colors hover:border-brand">
      <Gift className="size-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1"><span className="font-bold">Akce: {k.promo}</span><span className="text-ink-2"> · {promoSpotsLeft(left)}</span></span>
      <span className="hidden shrink-0 font-semibold text-brand-ink group-hover:underline sm:inline">{k.cta} →</span>
    </Link>
  );
}

/** Tlačítko „Přidat autobazar“ / „Přidat realitní kancelář“ v záhlaví kategorie. */
export function PartnerCtaButton({ kind }: { kind: PartnerKind }) {
  const k = PARTNER_KINDS[kind];
  // Na telefonu se text zalomí do dvou řádků, aby se tlačítko vešlo vedle nadpisu kategorie
  return <Link href={k.applyPath} className="btn btn-outline btn-sm h-auto min-h-11 max-w-[9.5rem] whitespace-normal py-1 text-left leading-tight sm:min-h-9 sm:max-w-none sm:whitespace-nowrap"><Store className="size-4 shrink-0 text-brand" />{k.cta}</Link>;
}

/** Pruh pod výpisem kategorie: pozvánka pro firmy + odkaz na seznam firem. */
export async function PartnerCtaCard({ kind }: { kind: PartnerKind }) {
  const k = PARTNER_KINDS[kind];
  const left = await promoLeft(kind);
  return (
    <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink"><KindIcon kind={kind} className="size-6" /></span>
      <div className="min-w-0 flex-1">
        {left > 0 && <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-ink"><Gift className="size-3.5" />{k.promo} · {promoSpotsLeft(left)}</p>}
        <h2 className="text-lg font-bold">Jste {k.accusative}? Zveřejněte celou nabídku zdarma</h2>
        <p className="mt-0.5 text-[15px] text-muted">Stačí odkaz na XML feed, který už máte. {k.stock[0].toUpperCase()}{k.stock.slice(1)} se načtou samy a každý den se aktualizují.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={k.applyPath} className="btn btn-primary">{k.cta}</Link>
        <Link href={k.listPath} className="btn btn-outline">{k.plural}</Link>
      </div>
    </div>
  );
}

// ——— přihláška ———

export function applyMetadata(kind: PartnerKind): Metadata {
  const k = PARTNER_KINDS[kind];
  const title = fitTitle([`${k.cta} zdarma – import nabídky z XML feedu | DEJINZERAT.cz`, `${k.cta} zdarma – import z XML feedu | DEJINZERAT.cz`, `${k.cta} zdarma – XML feed | DEJINZERAT.cz`]);
  const description = fitDescription(`${k.label} na DEJINZERAT.cz: celou nabídku (${k.stock}) zveřejníme zdarma z vašeho XML feedu, s denní aktualizací a vlastním firemním profilem.`);
  return { title: { absolute: title }, description, alternates: { canonical: k.applyPath }, ...social({ title, description, path: k.applyPath }) };
}

export async function PartnerApplyPage({ kind }: { kind: PartnerKind }) {
  const k = PARTNER_KINDS[kind];
  const [providers, me, left] = await Promise.all([
    api<{ captchaSiteKey: string | null }>('/auth/providers', { revalidate: 300, auth: false }).catch(() => ({ captchaSiteKey: null })),
    getMe(),
    promoLeft(kind),
  ]);
  const perks: [typeof Wallet, string, string][] = [
    [Wallet, 'Zdarma', 'Zveřejnění celé nabídky nic nestojí. Spolupráci můžete kdykoli ukončit.'],
    [RefreshCw, 'Samo se aktualizuje', `Každý den načteme nové ${k.stock}, přeneseme změny cen a prodané nabídky stáhneme.`],
    [Building2, 'Vlastní firemní profil', `Všechny ${k.stock} na jednom místě a v seznamu „${k.plural}“.`],
    [MessageSquare, 'Zájemci píšou vám', 'Zprávy chodí do firemního účtu, u každé nabídky je odkaz na váš web.'],
  ];
  return (
    <div className="container-x max-w-5xl py-8 sm:py-12">
      <nav className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted" aria-label="Drobečková navigace">
        <Link href="/" className="hover:text-ink">Domů</Link><span>/</span>
        <Link href={`/kategorie/${k.category}`} className="hover:text-ink">{kind === 'AUTO' ? 'Auto-moto' : 'Reality'}</Link><span>/</span>
        <span aria-current="page">{k.cta}</span>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1fr_1.35fr] lg:gap-10">
        <div>
          <h1 className="h-display text-3xl font-bold sm:text-4xl">{k.cta}</h1>
          {left > 0 && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft p-4">
              <Gift className="mt-0.5 size-6 shrink-0 text-brand" />
              <div>
                <p className="font-bold">Akce: {k.promo}</p>
                <p className="mt-0.5 text-sm text-ink-2">Platí pro prvních {PARTNER_PROMO.limit} schválených firem, {promoSpotsLeft(left)}. Akci zapíšeme k vašemu firemnímu účtu při schválení přihlášky.</p>
              </div>
            </div>
          )}
          <p className="mt-3 text-lg text-ink-2">Máte {kind === 'AUTO' ? 'autobazar' : 'realitní kancelář'}? Vaše {k.stock} zveřejníme na DEJINZERAT.cz automaticky z XML feedu – nic nepřepisujete ručně.</p>
          <ul className="mt-6 space-y-4">
            {perks.map(([Icon, t, d]) => (
              <li key={t} className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink"><Icon className="size-5" /></span>
                <div><div className="font-semibold">{t}</div><div className="text-[15px] text-muted">{d}</div></div>
              </li>
            ))}
          </ul>
          <div className="mt-8 rounded-2xl border border-line bg-surface-2 p-5 text-[15px]">
            <h2 className="font-bold">Jak to probíhá</h2>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink-2">
              <li>Vyplníte přihlášku s odkazem na XML feed.</li>
              <li>Feed zkontrolujeme a přihlášku schválíme, obvykle do 1 pracovního dne.</li>
              <li>Pošleme vám e-mail s přístupem k firemnímu účtu.</li>
              <li>Nabídky se načtou a dál se aktualizují samy.</li>
            </ol>
            <p className="mt-3 text-sm text-muted">Feed umíme číst ve formátu Heureka/Zboží.cz, Google Nákupy i z běžných {kind === 'AUTO' ? 'autobazarových' : 'realitních'} programů. Feed nemáte? Zaškrtněte to ve formuláři a ozveme se.</p>
          </div>
        </div>
        <div><PartnerApplyForm kind={kind} captchaSiteKey={providers.captchaSiteKey} email={me?.email ?? ''} /></div>
      </div>
    </div>
  );
}

// ——— veřejný seznam firem ———

interface Partner { id: string; name: string; city: string | null; avatarUrl: string | null; website: string | null; count: number; verified: boolean }

export function directoryMetadata(kind: PartnerKind): Metadata {
  const k = PARTNER_KINDS[kind];
  const title = fitTitle([`${k.plural} – seznam firem a jejich nabídky | DEJINZERAT.cz`, `${k.plural} – seznam firem a nabídek | DEJINZERAT.cz`, `${k.plural} – seznam firem | DEJINZERAT.cz`]);
  const description = fitDescription(`${k.plural} na DEJINZERAT.cz: přehled firem a všech jejich aktuálních nabídek (${k.stock}) na jednom místě.`, ['Kontakt, odkaz na web a zprávy prodejci zdarma.', 'Inzerce zdarma z celé České republiky.']);
  return { title: { absolute: title }, description, alternates: { canonical: k.listPath }, ...social({ title, description, path: k.listPath }) };
}

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export async function PartnerDirectoryPage({ kind }: { kind: PartnerKind }) {
  const k = PARTNER_KINDS[kind];
  const rows = await api<Partner[]>(`/partners?typ=${kind}`, { revalidate: 300, auth: false }).catch(() => [] as Partner[]);
  return (
    <div className="container-x py-6 sm:py-8">
      <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-sm text-muted" aria-label="Drobečková navigace">
        <Link href="/" className="hover:text-ink">Domů</Link><span>/</span>
        <Link href={`/kategorie/${k.category}`} className="hover:text-ink">{kind === 'AUTO' ? 'Auto-moto' : 'Reality'}</Link><span>/</span>
        <span aria-current="page">{k.plural}</span>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h-display text-2xl font-bold sm:text-3xl">{k.plural}</h1>
          <p className="mt-0.5 text-sm text-muted">{rows.length ? plural(rows.length, 'firma', 'firmy', 'firem') : 'Seznam se právě plní'}</p>
        </div>
        <Link href={k.applyPath} className="btn btn-primary btn-sm"><Store className="size-4" />{k.cta}</Link>
      </div>
      {rows.length ? (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => (
            <li key={p.id} className="card relative flex items-center gap-4 p-4 transition-colors hover:border-ink-2">
              <Avatar name={p.name} url={p.avatarUrl} size={56} />
              <div className="min-w-0 flex-1">
                <Link href={`/uzivatel/${p.id}`} className="flex items-center gap-1 font-semibold after:absolute after:inset-0">
                  <span className="truncate">{p.name}</span>{p.verified && <BadgeCheck className="size-4 shrink-0 text-trust" aria-label="IČO ověřeno v ARES" />}
                </Link>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
                  {p.city && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{p.city}</span>}
                  <span className="font-medium text-brand-ink">{plural(p.count, 'nabídka', 'nabídky', 'nabídek')}</span>
                </div>
                {p.website && <a href={p.website} target="_blank" rel="nofollow noopener noreferrer" className="relative z-10 mt-0.5 inline-flex items-center gap-1 text-xs text-muted hover:text-ink hover:underline">{host(p.website)}<ExternalLink className="size-3" /></a>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card mt-5 flex flex-col items-center gap-3 px-6 py-14 text-center">
          <KindIcon kind={kind} className="size-10 text-muted" />
          <h2 className="text-lg font-bold">Zatím tu žádná firma není</h2>
          <p className="max-w-md text-muted">Buďte první – {kind === 'AUTO' ? 'vaše vozy' : 'vaše nemovitosti'} zveřejníme zdarma z vašeho XML feedu.</p>
          <Link href={k.applyPath} className="btn btn-primary mt-1">{k.cta}</Link>
        </div>
      )}
      <p className="mt-6 text-sm text-muted">Hledáte konkrétní {k.stockOne}? <Link href={`/kategorie/${k.category}`} className="font-medium text-brand-ink hover:underline">Všechny nabídky v kategorii {kind === 'AUTO' ? 'Auto-moto' : 'Reality'}</Link></p>
    </div>
  );
}
