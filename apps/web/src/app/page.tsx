import Link from 'next/link';
import { Plus, Sparkles, Zap } from 'lucide-react';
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
import { HomeHero } from '@/components/season/season-hero';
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
    api<ListingCard[]>(`/listings/latest?limit=${HOME_LATEST + HOME_FILL}`, { auth: false }).catch(() => [] as ListingCard[]),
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
        <div className={`container-x ${season ? 'py-5 sm:py-8' : 'py-4 sm:py-5'}`}>
          {/* Sváteční přání (Administrace › Vzhled webu, docs/SVATECNI-VZHLED.md) */}
          {season?.greeting && (
            <p className="mb-3 flex justify-center"><span className="season-greeting max-w-[calc(100%-7.5rem)] rounded-full px-3.5 py-1.5 text-center text-[15px] font-semibold leading-snug sm:max-w-3xl">
              <Sparkles className="size-4 shrink-0" aria-hidden />{season.greeting}
            </span></p>
          )}
          <div className="mx-auto flex max-w-3xl flex-wrap items-baseline justify-center gap-x-2 text-center">
            <h1 className={`hero-title font-bold tracking-tight ${season ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'}`}>Co hledáte?</h1>
            <p className="hero-sub hidden text-sm text-muted sm:block">Inzeráty z celé České republiky. Vložení zdarma.</p>
          </div>
          <div className="mx-auto mt-3 max-w-3xl"><SearchBox size="lg" withLocation /></div>
          <div className="mx-auto mt-2.5 flex max-w-3xl justify-start gap-1.5 overflow-x-auto scrollbar-none sm:justify-center">
            {POPULAR.map((p) => <Link key={p} href={`/hledat?q=${encodeURIComponent(p)}&chytre=1`} className="chip h-7 shrink-0 px-2.5 text-[13px]">{p}</Link>)}
          </div>
        </div>
      </HomeHero>

      <Section id="kat" title="Kategorie" compact>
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

      <section className="container-x pt-16">
        <div className="card flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Máte něco na prodej?</h2>
            <p className="mt-1 text-muted">Inzerát vložíte do minuty. {me ? '' : 'Stačí se zaregistrovat e-mailem nebo přes Google.'}</p>
          </div>
          <div className="flex gap-2">
            {!me && <Link href="/registrace" className="btn btn-outline">Registrovat</Link>}
            <Link href="/pridat" className="btn btn-primary"><Plus className="size-4" strokeWidth={2.5} />Přidat inzerát</Link>
          </div>
        </div>
      </section>
    </>
  );
}
