import Link from 'next/link';
import { Fragment } from 'react';
import { redirect } from 'next/navigation';
import { ChevronLeft, ChevronRight, SearchX, Sparkles, SpellCheck, UserSearch } from 'lucide-react';
import { filtersFor, partnerKindForCategory, REGION_MAP_CATEGORIES, regionName, toSearchString, type SearchParams } from '@dej/shared';
import { api } from '@/lib/api';
import { getFavoriteIds, getSavedSearches, savedSearchKey } from '@/lib/favorites';
import { getFeedBanners, type GridAds, listPage, planGridAds } from '@/lib/feed-banners';
import { plural } from '@/lib/format';
import type { Category, SearchResult } from '@/lib/types';
import { CompareBar } from './compare';
import { Filters } from './filters';
import { ListingGrid } from './listing-card';
import { PartnerCtaButton, PartnerPromoStrip } from './partner-pages';
import { RegionMap } from './region-map';
import { SaveSearch } from './save-search';
import { SortSelect } from './sort-select';

type SP = Record<string, string | string[] | undefined>;

/** Banner za posledním inzerátem jen na plné stránce, kde je potřeba k doplnění řad (listPageSize). */
const withTrailing = (ads: GridAds | null, trailing: boolean): GridAds | null => (ads && trailing ? { ...ads, trailing } : ads);

/**
 * `crumbs` = drobečková navigace vstupní stránky (Domů / Kategorie / Město); bez ní se odvodí z kategorie.
 * `regionMap={false}` skryje mapu krajů (stránky konkrétního města mají lokalitu danou adresou).
 */
export async function SearchView({ searchParams, category, sub, basePath, heading, crumbs, regionMap = true }: { searchParams: SP; category?: string; sub?: string; basePath: string; heading?: string; crumbs?: { name: string; path: string }[]; regionMap?: boolean }) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) if (typeof v === 'string') qs.set(k, v);
  if (category) qs.set('kategorie', category);
  if (sub) qs.set('pod', sub);
  const mapCat = regionMap && REGION_MAP_CATEGORIES.includes(qs.get('kategorie') ?? '') ? qs.get('kategorie')! : null;
  // Počet inzerátů na stránku závisí na bannerech (plné řady na mobilu i počítači) – nastavení je v mezipaměti 30 s
  const feed = await getFeedBanners();
  const page = listPage(feed);
  qs.set('limit', String(page.limit));
  const [cats, res, favorites, saved, regionCounts] = await Promise.all([
    api<Category[]>('/categories', { revalidate: 60, auth: false }),
    api<SearchResult & { params: SearchParams }>(`/search?${qs}`, { auth: false }),
    getFavoriteIds(),
    getSavedSearches(),
    mapCat ? api<{ region: string; count: number }[]>(`/seo/regions?kategorie=${encodeURIComponent(mapCat)}${qs.get('pod') ? `&pod=${encodeURIComponent(qs.get('pod')!)}` : ''}`, { revalidate: 300, auth: false }).catch(() => []) : null,
  ]);
  const p = res.params;
  // Chytré hledání: přesměrujeme na URL s rozpoznanými filtry, ať je panel filtrů vyplněný a odkaz sdílitelný
  if (qs.get('chytre') === '1' && res.recognized?.length) {
    redirect(`${basePath}?${toSearchString(basePath === '/hledat' ? p : { ...p, category: undefined, sub: undefined })}&rozpoznano=${encodeURIComponent(res.recognized.join('|'))}`);
  }
  const recognized = typeof searchParams.rozpoznano === 'string' ? searchParams.rozpoznano.split('|') : [];
  const cat = cats.find((c) => c.slug === p.category);
  const subCat = cat?.children.find((s) => s.slug === p.sub);
  const filters = p.category ? filtersFor(p.category, p.sub) : [];
  const hasGeo = !!res.origin;
  // Auto-moto → „Přidat autobazar“, Reality → „Přidat realitní kancelář“ (docs/PRIHLASKA-PARTNERU.md)
  const partnerKind = partnerKindForCategory(p.category);
  const title = p.q ? `„${p.q}“` : heading ?? subCat?.name ?? cat?.name ?? 'Všechny inzeráty';
  const pageHref = (n: number) => {
    const { category: _c, sub: _s, ...rest } = p;
    const s = toSearchString({ ...(basePath === '/hledat' ? p : rest), page: n });
    return `${basePath}${s ? `?${s}` : ''}`;
  };

  return (
    <div className="container-x py-4 sm:py-5">
      <nav className="mb-2 flex flex-wrap items-center gap-1.5 text-sm text-muted" aria-label="Drobečková navigace">
        {crumbs ? crumbs.map((c, i) => (
          <Fragment key={c.path}>
            {i > 0 && <span>/</span>}
            {i === crumbs.length - 1 && i > 0 ? <span aria-current="page">{c.name}</span> : <Link href={c.path} className="hover:text-ink">{c.name}</Link>}
          </Fragment>
        )) : <>
          <Link href="/" className="hover:text-ink">Domů</Link><span>/</span>
          {cat ? <Link href={`/kategorie/${cat.slug}`} className="hover:text-ink">{cat.name}</Link> : <span>{heading ?? 'Hledání'}</span>}
          {subCat && <><span>/</span><Link href={`/kategorie/${cat!.slug}/${subCat.slug}`} className="hover:text-ink">{subCat.name}</Link></>}
        </>}
      </nav>
      {/* Tlačítka vpravo vedle nadpisu (i na telefonu) – „Přidat autobazar / realitní kancelář“ + zvonek hlídání, ať nezabírají místo pod nadpisem */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="h-display text-2xl font-bold [overflow-wrap:anywhere] sm:text-3xl">{title}</h1>
          <p className="mt-0.5 text-sm text-muted">{plural(res.total, 'inzerát', 'inzeráty', 'inzerátů')}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {partnerKind && <PartnerCtaButton kind={partnerKind} />}
          <SaveSearch key={savedSearchKey(p)} params={p} savedId={saved.get(savedSearchKey(p)) ?? null} label={[p.q, subCat?.name ?? cat?.name, p.city ?? (p.lat != null ? 'v okolí mé polohy' : p.region ? regionName(p.region) : ''), p.priceMax ? `do ${p.priceMax} Kč` : ''].filter(Boolean).join(', ') || 'Všechny inzeráty'} />
        </div>
      </div>
      {partnerKind && <PartnerPromoStrip kind={partnerKind} />}
      {recognized.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-brand-soft bg-brand-soft/50 px-4 py-2.5 text-sm">
          <Sparkles className="size-4 text-brand" /><span className="text-ink-2">Rozpoznali jsme:</span>
          {recognized.map((r) => <span key={r} className="rounded-full bg-surface px-2.5 py-0.5 font-semibold">{r}</span>)}
        </div>
      )}
      {cat && !subCat && (
        <div className="mt-3 flex gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {cat.children.map((s) => <Link key={s.slug} href={`/kategorie/${cat.slug}/${s.slug}`} className="chip h-7 shrink-0 px-2.5 text-[13px]">{s.name}<span className="text-muted">{s.count}</span></Link>)}
        </div>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-[248px_1fr]">
        <div className="space-y-4">
          {regionCounts && <div className="max-w-sm lg:max-w-none"><RegionMap counts={regionCounts} /></div>}
          <div className="flex items-center justify-between gap-3 lg:block">
            <Filters categories={cats} filters={filters} fixedCategory={basePath !== '/hledat'} total={res.total} />
            <div className="lg:hidden"><SortSelect hasGeo={hasGeo} /></div>
          </div>
        </div>
        <section aria-label="Výsledky" className="-mt-4 lg:mt-0">
          <div className="mb-3 hidden items-center justify-end gap-3 lg:flex">
            <SortSelect hasGeo={hasGeo} />
          </div>
          {res.seller && <SellerNote seller={res.seller} />}
          {res.fuzzy && (
            <p className="mb-4 flex items-start gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
              <SpellCheck className="mt-0.5 size-4 shrink-0 text-brand" />Přesnou shodu jsme nenašli, zobrazujeme podobné výsledky.
            </p>
          )}
          {res.hits.length ? <ListingGrid items={res.hits} favorites={favorites} ads={withTrailing(planGridAds(feed), page.trailing && res.hits.length === page.limit)} /> : (
            <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
              <SearchX className="size-10 text-muted" strokeWidth={1.5} />
              <h2 className="text-lg font-bold">Nic jsme nenašli</h2>
              <p className="max-w-sm text-muted">Zkuste upravit filtry, nebo si hledání uložte – pošleme vám upozornění, jakmile se objeví odpovídající inzerát.</p>
            </div>
          )}
          {res.pages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-2" aria-label="Stránkování">
              {res.page > 1 && <Link href={pageHref(res.page - 1)} className="btn btn-outline btn-sm"><ChevronLeft className="size-4" />Předchozí</Link>}
              <span className="px-3 text-sm text-muted">Strana {res.page} z {res.pages}</span>
              {res.page < res.pages && <Link href={pageHref(res.page + 1)} className="btn btn-outline btn-sm">Další<ChevronRight className="size-4" /></Link>}
            </nav>
          )}
        </section>
      </div>
      <CompareBar />
    </div>
  );
}

/** Vysvětlení u hledání podle e-mailu / IČO – hlavně když nic nenajde (skrytý e-mail se nehledá). */
function SellerNote({ seller }: { seller: NonNullable<SearchResult['seller']> }) {
  const label = seller.type === 'ico' ? `IČO ${seller.value}` : `e-mailu ${seller.value}`;
  const text = seller.type === 'ico'
    ? (seller.sellers ? 'Zobrazujeme inzeráty firmy s tímto IČO a inzeráty, kde je IČO uvedené v textu.' : 'Žádný prodejce s tímto IČO u nás není, zobrazujeme inzeráty, kde je IČO uvedené v textu.')
    : (seller.sellers ? 'Zobrazujeme inzeráty prodejce s tímto e-mailem a inzeráty, kde je e-mail uvedený v textu.' : 'Prodejce s tímto veřejným e-mailem jsme nenašli (skryté e-maily se nehledají), zobrazujeme inzeráty, kde je e-mail uvedený v textu.');
  return (
    <p className="mb-4 flex items-start gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
      <UserSearch className="mt-0.5 size-4 shrink-0 text-brand" /><span>Hledání podle {label}. {text}</span>
    </p>
  );
}
