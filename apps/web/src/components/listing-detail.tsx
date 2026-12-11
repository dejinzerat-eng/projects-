import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { BadgeCheck, Building2, ShieldCheck, CalendarDays, ExternalLink, Eye, Heart, MapPin, Pencil, Star } from 'lucide-react';
import { Avatar } from '@/components/avatar';
import { CompareBar, CompareToggle } from '@/components/compare';
import { ContactBox } from '@/components/contact-box';
import { FavoriteButton } from '@/components/favorite-button';
import { Gallery } from '@/components/gallery';
import { ListingGrid } from '@/components/listing-card';
import { ReportButton } from '@/components/report-button';
import { SellerStatus } from '@/components/seller-status';
import { ShareButton } from '@/components/share-button';
import { can, DESC_FILLERS, fitDescription, fitTitle, listingPath, parseVideoUrl } from '@dej/shared';
import { TeamMessageButton } from '@/components/admin/team-message';
import { PromoteSwitches } from '@/components/admin/promote-switches';
import { ChangeCategoryButton } from '@/components/admin/change-category';
import { TrackView } from '@/components/track-view';
import { api, ApiError, getMe } from '@/lib/api';
import { getFavoriteIds } from '@/lib/favorites';
import { listingJsonLd } from '@/lib/jsonld';
import { SITE_NAME, social } from '@/lib/seo';
import { ago, CONDITION_LABEL, OFFER_LABEL, plural, price, STATUS_LABEL } from '@/lib/format';
import type { FilterDef, ListingCard } from '@/lib/types';
import { BackButton } from '@/components/back-button';

interface Detail {
  /** number = číslo inzerátu na konci adresy (docs/ADRESY-INZERATU.md) */
  id: string; number: number; slug: string; title: string; description: string; categoryId: string; price: number | null; priceNegotiable: boolean; currency: string;
  condition: string | null; offerType: string; status: string; city: string; region: string; zip: string | null; attributes: Record<string, unknown>;
  videoUrl: string | null; views: number; publishedAt: string | null; createdAt: string; expiresAt: string;
  images: { url: string; thumbUrl: string; width?: number | null }[]; category: { slug: string; name: string; parent: { slug: string; name: string } | null };
  seller: { id: string; name: string; avatarUrl: string | null; city: string | null; createdAt: string; phoneVerified: boolean; emailVerified: boolean; isBusiness: boolean; companyName: string | null; companyVerified?: boolean; companyId?: string | null; lastSeenAt: string | null; rating: number | null; reviewCount: number; activeListings: number; hasPhone: boolean; hasEmail?: boolean };
  favorites: number; isFavorite: boolean; isOwner: boolean; filters: FilterDef[];
  /** Nabídka partnera z XML feedu: odkaz na jeho web */
  sourceUrl?: string | null;
}
interface Promotion { id: string; status: string; topUntil: string | null; highlightedUntil: string | null }

/**
 * Detail inzerátu – společný pro novou adresu /kategorie/podkategorie/nazev-CISLO i starou
 * /inzerat/<id>/<nazev> (docs/ADRESY-INZERATU.md). ref = číslo inzerátu nebo jeho ID.
 */
async function load(ref: string) {
  let l: Detail;
  try { l = await api<Detail>(`/listings/${encodeURIComponent(ref)}`); } catch (e) { if (e instanceof ApiError && e.status === 404) await gone(ref); throw e; }
  // Dávno vypršelé nebo prodané inzeráty návštěvníky (ne autora) přesměrujeme stejně jako smazané
  if (!l.isOwner && ['EXPIRED', 'SOLD'].includes(l.status)) await gone(l.id, false);
  return l;
}

/** Smazaný / dávno neaktivní inzerát: trvalé přesměrování (308) do jeho kategorie, jinak 404. */
async function gone(id: string, orNotFound = true) {
  const g = await api<{ path: string | null; status: string }>(`/seo/gone/${encodeURIComponent(id)}`, { auth: false }).catch(() => null);
  // Zamítnutý inzerát se po námitce může vrátit – trvalé (prohlížečem cachované) přesměrování jen u ostatních
  if (g?.path) (g.status === 'REJECTED' ? redirect : permanentRedirect)(`${g.path}?odstraneno=1`);
  if (orNotFound) notFound();
}

export async function listingDetailMetadata(ref: string): Promise<Metadata> {
  const l = await load(ref);
  const path = listingPath(l);
  const pr = price(l.price, l.priceNegotiable, l.currency, l.offerType);
  // Titulek do 60 znaků, popis 110–160 znaků (docs/SEO-DELKY.md)
  const title = fitTitle([`${l.title} – ${pr}, ${l.city} | ${SITE_NAME}`, `${l.title} – ${pr} | ${SITE_NAME}`, `${l.title} | ${SITE_NAME}`], { head: l.title, tail: ` | ${SITE_NAME}` });
  const desc = fitDescription(`${pr} · ${l.city} · ${l.description}`, [`Inzerát na ${SITE_NAME} – kontaktujte prodejce zprávou zdarma.`, ...DESC_FILLERS]);
  return {
    title: { absolute: title }, description: desc,
    alternates: { canonical: path },
    ...social({ title: l.title, description: desc, path, image: l.images[0]?.url, type: 'article' }),
    robots: ['ACTIVE', 'RESERVED'].includes(l.status) ? undefined : { index: false },
  };
}

const videoEmbed = (url: string) => parseVideoUrl(url)?.embed ?? null;

/**
 * path = cesta, na které návštěvník je; search = její parametry („?…“ nebo prázdné).
 * Když se liší od kanonické adresy (stará podoba, změněný název či kategorie), trvale přesměruje.
 */
export async function ListingDetail({ refId, path, search = '' }: { refId: string; path: string; search?: string }) {
  const [l, me] = await Promise.all([load(refId), getMe()]);
  const canonical = listingPath(l);
  if (path !== canonical) permanentRedirect(`${canonical}${search}`);
  const [similar, promo] = await Promise.all([
    api<ListingCard[]>(`/listings/${l.id}/similar`, { auth: false }).catch(() => []),
    // Administrátor (oprávnění listings.promote) vidí přímo u inzerátu přepínače Topování a Zvýraznění
    can(me?.role, 'listings.promote') ? api<Promotion>(`/admin/listings/${l.id}/promote`).catch(() => null) : Promise.resolve(null),
  ]);
  const canMessage = can(me?.role, 'support.handle') && !l.isOwner;
  // Změna kategorie přímo u inzerátu (docs/ZMENA-KATEGORIE.md) – kdo smí upravovat cizí inzeráty
  const canMove = can(me?.role, 'listings.edit');
  const parent = l.category.parent ?? l.category;
  const params2 = l.filters.map((f) => ({ f, v: l.attributes[f.key] })).filter((x) => x.v !== undefined && x.v !== '');
  const fmt = (f: FilterDef, v: unknown) => f.type === 'boolean' ? 'Ano' : f.type === 'range' ? `${new Intl.NumberFormat('cs-CZ').format(Number(v))}${f.unit ? ` ${f.unit}` : ''}` : Array.isArray(v) ? v.join(', ') : String(v);
  const embed = l.videoUrl ? videoEmbed(l.videoUrl) : null;
  const jsonLd = listingJsonLd(l);

  return (
    <div className="container-x py-4 sm:py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {l.category.parent && <TrackView id={l.id} cat={l.category.parent.slug} sub={l.category.slug} />}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 sm:mb-4">
        <BackButton fallback={`/kategorie/${parent.slug}/${l.category.slug}`} />
        <nav className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted" aria-label="Drobečková navigace">
          <Link href="/" className="hover:text-ink">Domů</Link><span>/</span>
          <Link href={`/kategorie/${parent.slug}`} className="hover:text-ink">{parent.name}</Link><span>/</span>
          <Link href={`/kategorie/${parent.slug}/${l.category.slug}`} className="hover:text-ink">{l.category.name}</Link>
        </nav>
      </div>

      {l.isOwner && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 pl-4">
          <span className="text-sm">Toto je váš inzerát · stav: <b>{STATUS_LABEL[l.status]}</b> · {plural(l.views, 'zobrazení', 'zobrazení', 'zobrazení')} · {plural(l.favorites, 'uložení', 'uložení', 'uložení')}</span>
          <div className="flex gap-2"><Link href={`/inzerat/${l.id}/upravit`} className="btn btn-dark btn-sm"><Pencil className="size-4" />Upravit</Link><Link href="/muj-ucet/inzeraty" className="btn btn-outline btn-sm">Moje inzeráty</Link></div>
        </div>
      )}

      {(promo || canMessage || canMove) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 pl-4" aria-label="Administrace inzerátu">
          <span className="inline-flex items-center gap-1.5 text-sm"><ShieldCheck className="size-4 text-brand" /><b>Administrace</b>{promo && <> · stav: {STATUS_LABEL[promo.status]}</>}</span>
          <div className="flex flex-wrap items-center gap-2">
            {promo && <PromoteSwitches id={promo.id} topUntil={promo.topUntil} highlightedUntil={promo.highlightedUntil} />}
            {/* Zpráva prodejci od týmu (docs/ZPRAVY-OD-ADMINISTRACE.md) */}
            {canMove && <ChangeCategoryButton listing={{ id: l.id, title: l.title, categoryId: l.categoryId }} navigate />}
            {canMessage && <TeamMessageButton user={{ id: l.seller.id, name: l.seller.name }} listing={{ id: l.id, title: l.title }} label="Napsat prodejci" />}
            {promo && <Link href={`/admin/inzeraty?status=ALL&q=${promo.id}`} className="btn btn-ghost btn-sm">V administraci</Link>}
          </div>
        </div>
      )}

      {/* minmax(0,…): sloupec se neroztáhne podle nejširšího obsahu (vodorovně posuvné řady fotek a rychlých zpráv) */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <Gallery images={l.images} title={l.title} />

          <div className="mt-6 lg:hidden"><Summary l={l} /></div>

          {/* Typ nabídky a stav ukážeme i u kategorií bez parametrů (např. Služby, Za odvoz) */}
          {(params2.length > 0 || l.condition || l.offerType !== 'SELL') && (
            <section className="mt-8">
              <h2 className="mb-3 text-xl font-bold">Parametry</h2>
              <dl className="grid grid-cols-1 overflow-hidden rounded-2xl border border-line bg-surface sm:grid-cols-2">
                {l.condition && <Row k="Stav" v={CONDITION_LABEL[l.condition]} />}
                <Row k="Typ nabídky" v={OFFER_LABEL[l.offerType]} />
                {params2.map(({ f, v }) => <Row key={f.key} k={f.label} v={fmt(f, v)} />)}
              </dl>
            </section>
          )}

          <section className="mt-8">
            <h2 className="mb-3 text-xl font-bold">Popis</h2>
            <div className="whitespace-pre-line break-words text-[16px] leading-relaxed text-ink-2">{l.description}</div>
          </section>

          {embed && (
            <section className="mt-8">
              <h2 className="mb-3 text-xl font-bold">Video</h2>
              <iframe src={embed} title="Video k inzerátu" className="aspect-video w-full rounded-2xl" allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
            </section>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-5 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-4" />Vloženo {ago(l.publishedAt ?? l.createdAt)}</span>
            <span className="inline-flex items-center gap-1.5"><Eye className="size-4" />{plural(l.views, 'zobrazení', 'zobrazení', 'zobrazení')}</span>
            <span className="inline-flex items-center gap-1.5"><Heart className="size-4" />{plural(l.favorites, 'uložení', 'uložení', 'uložení')}</span>
            <span>Číslo inzerátu {l.number}</span>
            {!l.isOwner && <span className="ml-auto"><ReportButton targetType="LISTING" targetId={l.id} label="Nahlásit inzerát" /></span>}
          </div>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="hidden lg:block"><Summary l={l} /></div>
          {!l.isOwner && ['ACTIVE', 'RESERVED'].includes(l.status) && (
            <div className="card p-5" id="kontakt">
              <h2 className="mb-3 font-bold">Napsat prodejci</h2>
              <ContactBox listingId={l.id} loggedIn={!!me} hasPhone={l.seller.hasPhone} hasEmail={!!l.seller.hasEmail} sellerName={l.seller.name} />
            </div>
          )}
          <Link href={`/uzivatel/${l.seller.id}`} className="card flex items-center gap-4 p-5 transition hover:shadow-pop">
            <Avatar name={l.seller.name} url={l.seller.avatarUrl} size={52} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-bold">
                <span className="truncate">{l.seller.companyVerified && l.seller.companyName ? l.seller.companyName : l.seller.name}</span>
                {l.seller.phoneVerified && <BadgeCheck className="size-[18px] shrink-0 text-trust" aria-label="Ověřený prodejce" />}
              </div>
              {l.seller.companyVerified && <div className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium text-trust"><Building2 className="size-4 shrink-0" />Ověřená firma</div>}
              <div className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                {l.seller.reviewCount > 0 ? <><Star className="size-4 fill-top text-top" /><b className="text-ink">{l.seller.rating?.toFixed(1)}</b> ({l.seller.reviewCount})</> : 'Zatím bez hodnocení'}
                <span>·</span>{plural(l.seller.activeListings, 'inzerát', 'inzeráty', 'inzerátů')}
              </div>
              <div className="text-sm text-muted">Registrace: {new Date(l.seller.createdAt).toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' })}</div>
            </div>
          </Link>
          <SellerStatus isBusiness={l.seller.isBusiness} companyName={l.seller.companyName} companyId={l.seller.companyId} />
          {l.sourceUrl && /^https?:\/\//.test(l.sourceUrl) && (
            <a href={l.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="card flex items-center gap-3 p-4 text-sm font-medium transition hover:shadow-pop">
              <ExternalLink className="size-[18px] shrink-0 text-muted" />
              <span className="min-w-0 flex-1">Nabídka na webu prodejce<span className="block truncate text-xs font-normal text-muted">{new URL(l.sourceUrl).hostname.replace(/^www\./, '')}</span></span>
            </a>
          )}
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="mt-14">
          <h2 className="h-display mb-5 text-2xl font-bold">Podobné nabídky</h2>
          <ListingGrid items={similar.slice(0, 8)} favorites={await getFavoriteIds()} trim />
        </section>
      )}
      <CompareBar />
    </div>
  );
}

function Summary({ l }: { l: Detail }) {
  return (
    <div className="card p-5">
      {l.status !== 'ACTIVE' && <div className="badge mb-2 bg-ink text-paper">{STATUS_LABEL[l.status]}</div>}
      <h1 className="h-display break-words text-2xl font-bold leading-tight sm:text-[28px]">{l.title}</h1>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-3xl font-bold tracking-tight">{price(l.price, l.priceNegotiable, l.currency, l.offerType)}</span>
        {l.priceNegotiable && l.price != null && <span className="text-sm text-muted">· k jednání</span>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 text-ink-2"><MapPin className="size-4 text-muted" />{l.city}{l.zip ? `, ${l.zip.replace(/(\d{3})(\d{2})/, '$1 $2')}` : ''}</span>
        {l.condition && <span className="rounded-md bg-surface-2 px-2 py-0.5">{CONDITION_LABEL[l.condition]}</span>}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 [&_.btn]:h-10 [&_.btn]:px-2 [&_.btn]:text-sm">
        <FavoriteButton id={l.id} initial={l.isFavorite} large />
        <CompareToggle id={l.id} />
        <ShareButton title={l.title} />
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 border-b border-line px-4 py-3 text-[15px] sm:odd:border-r"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words text-right font-semibold">{v}</dd></div>;
}
