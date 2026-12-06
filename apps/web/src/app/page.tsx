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
  // Inzeráty navíc (…Fill) se ukážou jen na počítači, aby řady s bannerem byly plné (bez děr)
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
          <ListingGrid items={premium} favorites={favorites} ads={premiumAds} fill={premiumFill} />
        </Section>
      )}

      {featured.length > 0 && (
        <Section id="dop" title="Doporučené nabídky" subtitle="Čerstvé nabídky ověřených prodejců a firem" href="/hledat">
          <ListingGrid items={featured} favorites={favorites} ads={featuredAds} fill={featuredFill} />
        </Section>
      )}

      <RecommendedListings loggedIn={!!me} />

      <Section id="nove" title="Nejnovější nabídky" href="/hledat?razeni=newest">
        {latest.length ? <ListingGrid items={latest} favorites={favorites} ads={latestAds} fill={latestFill} /> : <p className="card p-8 text-center text-muted">Zatím tu nejsou žádné inzeráty. Buďte první.</p>}
      </Section>

      {popularCats.length > 0 && (
        <Section id="obl" title="Oblíbené kategorie">
          <div className="flex flex-wrap gap-2">
            {popularCats.map((c) => <Link key={c.slug} href={`/kategorie/${c.slug}`} className="chip">{c.name}<span className="text-muted">{c.count}</span></Link>)}
          </div>
        </Section>
      )}

      {/* Pole „Máte něco na prodej?“ s ilustrací (docs/POLE-PRIDAT-INZERAT.md): mobil obrázek nahoře, od 1024 px vpravo. */}
      <section className="container-x pt-16">
        <div className="card grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-stretch">
          <div className="relative aspect-[2/1] sm:aspect-[5/2] lg:order-2 lg:aspect-auto lg:min-h-[300px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...sellPromoImg('/img/uvod/mate-neco-na-prodej.webp')} alt="Auto, dům, elektronika, zvířata, oblečení, hračky a další věci, které můžete prodat"
              width={1200} height={600} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-center" />
            {/* jemný přechod do karty, aby obrázek splynul s textem */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface to-transparent lg:inset-y-0 lg:left-0 lg:right-auto lg:h-auto lg:w-24 lg:bg-gradient-to-r" />
          </div>
          <div className="flex flex-col items-start justify-center gap-5 p-5 pt-3 sm:p-8 lg:order-1 lg:p-10">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Máte něco na prodej?</h2>
              <p className="mt-1.5 text-base text-muted sm:text-lg">Inzerát vložíte do minuty. {me ? '' : 'Stačí se zaregistrovat e-mailem nebo přes Google.'}</p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
              <Link href="/pridat" className="btn btn-primary btn-lg w-full sm:w-auto"><Plus className="size-5" strokeWidth={2.5} />Přidat inzerát</Link>
              {!me && <Link href="/registrace" className="btn btn-outline btn-lg w-full sm:order-first sm:w-auto">Registrovat</Link>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
