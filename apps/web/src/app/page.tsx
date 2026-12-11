import Link from 'next/link';
import { Plus, Zap } from 'lucide-react';
import { HomeSection as Section } from '@/components/home-section';
import { CategoryArt } from '@/components/icons';
import { ListingGrid } from '@/components/listing-card';
import { RecommendedListings } from '@/components/recommended-listings';
import { SearchBox } from '@/components/search-box';
import { api, getMe } from '@/lib/api';
import { getFavoriteIds } from '@/lib/favorites';
import { HOME_FEATURED, HOME_FILL, HOME_LATEST, homeLatestCount } from '@dej/shared';
import { getFeedBanners, planHomeAds } from '@/lib/feed-banners';
import type { Category, ListingCard } from '@/lib/types';
import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { organization, website } from '@/lib/jsonld';
import { getOperator } from '@/lib/operator';
import { getSeason } from '@/lib/season';
import { sellPromoImg } from '@/lib/img';
import { HomeHero, SeasonIcon } from '@/components/season/season-hero';
import { HOME_DESCRIPTION, HOME_TITLE, social } from '@/lib/seo';

// Kanonická adresa bez parametrů. Titulek a popis lze upravit ve Správě SEO.
export async function generateMetadata(): Promise<Metadata> {
  const s = await api<{ homeTitle?: unknown; homeDescription?: unknown }>('/settings/public', { revalidate: 300, auth: false }).catch(() => null);
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const title = text(s?.homeTitle) ?? HOME_TITLE, description = text(s?.homeDescription);
  return {
    title: { absolute: title },
    ...(description ? { description } : {}),
    alternates: { canonical: '/' },
    ...social({ title, description: description ?? HOME_DESCRIPTION, path: '/' }),
  };
}

const POPULAR = ['iPhone 15', 'Byt 2+kk Praha', 'Kočárek', 'Horské kolo do 15 000 Kč', 'Škoda Octavia'];

export default async function Home() {
  const [cats, premiumAll, featuredAll, latestAll, me, favorites, operator, feed, season] = await Promise.all([
    api<Category[]>('/categories', { revalidate: 60, auth: false }).catch(() => [] as Category[]),
    api<ListingCard[]>(`/search/premium?limit=${8 + HOME_FILL}`, { auth: false }).catch(() => [] as ListingCard[]),
    api<ListingCard[]>(`/listings/featured?limit=${HOME_FEATURED + HOME_FILL}`, { auth: false }).catch(() => [] as ListingCard[]),
    api<ListingCard[]>(`/listings/latest?limit=${HOME_LATEST + HOME_FILL}&mix=kategorie`, { auth: false }).catch(() => [] as ListingCard[]),
    getMe(),
    getFavoriteIds(),
    getOperator(),
    getFeedBanners(),
    getSeason(),
  ]);
  // Reklamní bannery jen mezi inzeráty: po každých 4 řadách (8 inzerátech) přes všechny sekce, nejvýš 3 na stránce
  // (přání Kose 2. 12. 2026; docs/BANNERY-MEZI-INZERATY.md). Doporučené 8 + Nejnovější 16 = 12 řad po 2 na mobilu.
  // Celkem 12 řad: jsou-li Prémiové nabídky, Nejnovějších se ukáže méně (aspoň 4 řady)
  // Inzeráty navíc (…Fill) doplní poslední řadu každé sekce při 2, 3 i 4 sloupcích (bez děr, i bez banneru)
  const premium = premiumAll.slice(0, 8), premiumFill = premiumAll.slice(8);
  const featured = featuredAll.slice(0, HOME_FEATURED), featuredFill = featuredAll.slice(HOME_FEATURED);
  const latestN = homeLatestCount(premium.length, featured.length);
  const latest = latestAll.slice(0, latestN), latestFill = latestAll.slice(latestN, latestN + HOME_FILL);
  const [premiumAds, featuredAds, latestAds] = planHomeAds(feed, [premium.length, featured.length, latest.length]);
  const popularCats = [...cats].sort((a, b) => b.count - a.count).slice(0, 6);

  return (
    <>
      <JsonLd data={[website(), organization(operator)]} />
      {/* Kompaktní úvod: nadpis na jednom řádku, hledání včetně lokality (dříve sekce „Nabídky v okolí“) a tipy. */}
      <HomeHero season={season}>
        <div className="container-x py-4 sm:py-5">
          {/* Sváteční přání (Administrace › Motiv, docs/SVATECNI-VZHLED.md) – jen jemný detail nad nadpisem */}
          {season?.greeting && (
            <p className="season-greeting mx-auto mb-1.5 flex max-w-3xl items-center justify-center gap-2 text-center text-[15px] font-semibold leading-snug">
              <SeasonIcon id={season.id} />{season.greeting}
            </p>
          )}
          <div className="mx-auto flex max-w-3xl flex-wrap items-baseline justify-center gap-x-2 text-center">
            <h1 className="hero-title text-xl font-bold tracking-tight sm:text-2xl">Co hledáte?</h1>
            <p className="hero-sub hidden text-sm text-muted sm:block">Inzeráty z celé České republiky. Vložení zdarma.</p>
          </div>
          <div className="mx-auto mt-3 max-w-3xl"><SearchBox size="lg" withLocation /></div>
          <div className="mx-auto mt-2.5 flex max-w-3xl justify-start gap-1.5 overflow-x-auto scrollbar-none sm:justify-center">
            {POPULAR.map((p) => <Link key={p} href={`/hledat?q=${encodeURIComponent(p)}&chytre=1`} className="chip h-7 shrink-0 px-2.5 text-[13px]">{p}</Link>)}
          </div>
        </div>
      </HomeHero>

      <Section id="kat" title="Kategorie" hideTitle>
        {/* Karty kategorií s 3D ilustrací (vybráno 29. 11. 2026, docs/IKONY-KATEGORII.md) */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3">
          {cats.map((c) => (
            <Link key={c.slug} href={`/kategorie/${c.slug}`} className="cat-card">
              <CategoryArt slug={c.slug} icon={c.icon} className="size-11 sm:size-[52px]" />
              <span className="min-w-0 text-[13.5px] font-semibold leading-snug text-ink sm:text-sm">{c.name}</span>
            </Link>
          ))}
        </div>
      </Section>

      {premium.length > 0 && (
        <Section id="premium" title="Prémiové a zvýrazněné nabídky" subtitle={<span className="inline-flex items-center gap-1"><Zap className="size-3.5 text-top" />Topované a zvýrazněné inzeráty</span>}>
          <ListingGrid items={premium} favorites={favorites} ads={premiumAds} fill={premiumFill} trim />
        </Section>
      )}

      {featured.length > 0 && (
        <Section id="dop" title="Doporučené nabídky" subtitle="Čerstvé nabídky ověřených prodejců a firem" href="/hledat">
          <ListingGrid items={featured} favorites={favorites} ads={featuredAds} fill={featuredFill} trim />
        </Section>
      )}

      <RecommendedListings loggedIn={!!me} />

      <Section id="nove" title="Nejnovější nabídky" href="/hledat?razeni=newest">
        {latest.length ? <ListingGrid items={latest} favorites={favorites} ads={latestAds} fill={latestFill} trim /> : <p className="card p-8 text-center text-muted">Zatím tu nejsou žádné inzeráty. Buďte první.</p>}
      </Section>

      {popularCats.length > 0 && (
        <Section id="obl" title="Oblíbené kategorie">
          <div className="flex flex-wrap gap-2">
            {popularCats.map((c) => <Link key={c.slug} href={`/kategorie/${c.slug}`} className="chip">{c.name}<span className="text-muted">{c.count}</span></Link>)}
          </div>
        </Section>
      )}

      {/* Pole „Máte něco na prodej?“ (docs/POLE-PRIDAT-INZERAT.md): mobil a tablet malý telefon v prázdném místě vpravo dole,
          počítač (od 1024 px) velká ilustrace vpravo vedle textu. */}
      <section className="container-x pt-16">
        <div className="card relative flex items-center gap-10 p-5 sm:p-8 lg:p-10">
          <div className="flex flex-1 flex-col items-start gap-5">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Máte něco na prodej?</h2>
              <p className="mt-1.5 pr-[100px] text-base text-muted sm:pr-[170px] sm:text-lg lg:pr-0">Inzerát vložíte do minuty{me ? '.' : ', klidně i bez registrace.'}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link href="/pridat" className="btn btn-primary btn-lg"><Plus className="size-5" strokeWidth={2.5} />Přidat inzerát</Link>
              {!me && <Link href="/registrace" className="btn btn-outline btn-lg sm:order-first">Registrovat</Link>}
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/uvod/prodej-telefon-mobil.webp" alt="" width={300} height={360} loading="lazy" decoding="async"
            className="pointer-events-none absolute bottom-4 right-4 w-[92px] sm:bottom-auto sm:right-8 sm:top-1/2 sm:w-[130px] sm:-translate-y-1/2 lg:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...sellPromoImg('/img/uvod/prodej-telefon.webp')} alt="Telefon s ukázkou inzerátu a kolem něj věci na prodej: auto, dům, gauč, oblečení, pes a notebook"
            width={1200} height={600} loading="lazy" decoding="async"
            className="hidden aspect-[2/1] w-[460px] flex-none rounded-2xl object-contain lg:block xl:w-[520px]" />
        </div>
      </section>
    </>
  );
}
