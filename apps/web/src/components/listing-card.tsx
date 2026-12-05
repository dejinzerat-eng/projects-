import Link from 'next/link';
import { BadgeCheck, Building2, MapPin, Zap } from 'lucide-react';
import { ago, CONDITION_LABEL, listingUrl, offerBadge, price } from '@/lib/format';
import { gridFillCount, mixFeed } from '@dej/shared';
import type { GridAds } from '@/lib/feed-banners';
import type { ListingCard as L } from '@/lib/types';
import { FavoriteButton } from './favorite-button';
import { FeedBanner } from './feed-banner';
import { cardImg } from '@/lib/img';

export function ListingCard({ l, priority, favorite }: { l: L; priority?: boolean; favorite?: boolean }) {
  const offer = offerBadge(l.offerType);
  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-surface border transition-shadow hover:shadow-card ${l.highlighted ? 'border-brand' : 'border-line'}`}>
      <Link href={listingUrl(l)} className="absolute inset-0 z-10" aria-label={l.title} />
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-2">
        {l.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...cardImg(l.image)} alt="" loading={priority ? 'eager' : 'lazy'} decoding="async" className="size-full object-cover" />
        ) : <div className="size-full grid place-items-center text-muted text-sm">Bez fotky</div>}
        <div className="absolute left-2 top-2 flex gap-1">
          {l.isTop && <span className="badge bg-surface text-ink shadow-card"><Zap className="size-3 text-brand" />Top</span>}
          {l.status === 'RESERVED' && <span className="badge bg-ink text-paper">Rezervováno</span>}
          {l.status === 'SOLD' && <span className="badge bg-ink text-paper">Prodáno</span>}
          {l.status === 'EXPIRED' && <span className="badge bg-ink text-paper">Ukončeno</span>}
        </div>
        <FavoriteButton id={l.id} initial={favorite} category={{ cat: l.parentCategorySlug, sub: l.categorySlug }} className="absolute right-2 top-2 z-20" />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <div className="text-[16px] font-bold tracking-tight">{price(l.price, l.priceNegotiable, l.currency, l.offerType)}</div>
        {/* Nadpis zvýrazněný (Kos 5. 12. 2026): tučný, tmavý, větší; při najetí smaragdový. docs/NADPISY-INZERATU.md */}
        <h3 className="line-clamp-2 text-[15.5px] font-semibold leading-snug text-ink transition-colors group-hover:text-brand-ink sm:text-[16px]">{l.title}</h3>
        <div className="mt-auto flex items-center gap-1.5 pt-2 text-[12.5px] text-muted">
          <MapPin className="size-3.5 shrink-0" />
          <span className="truncate">{l.city}{l.distanceKm != null ? ` · ${l.distanceKm} km` : ''}</span>
          <span aria-hidden>·</span>
          <span className="shrink-0">{ago(l.createdAt)}</span>
        </div>
        {(offer || l.verified || l.condition || l.isBusiness) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            {offer && <span className="rounded-md bg-brand-soft px-1.5 py-0.5 font-semibold text-brand-ink">{offer}</span>}
            {l.condition && <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-ink-2">{CONDITION_LABEL[l.condition]}</span>}
            {l.isBusiness && <span className="inline-flex items-center gap-1 font-medium text-ink-2"><Building2 className="size-3.5" />Firma</span>}
            {l.verified && <span className="inline-flex items-center gap-1 text-trust font-medium"><BadgeCheck className="size-3.5" />Ověřený</span>}
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * Mřížka inzerátů. `favorites` = ID oblíbených přihlášeného uživatele (srdíčka svítí správně).
 * `ads` = reklamní bannery zamíchané mezi inzeráty (za každým N-tým, přes 2 sloupce; docs/BANNERY-MEZI-INZERATY.md).
 * `grid-flow-row-dense`: když se banner na širší obrazovce nevejde na konec řádku, prázdné místo zaplní další inzerát.
 * `fill` = záložní inzeráty jen pro počítač: doplní poslední řadu při 3 (md) a 4 (xl) sloupcích, aby v mřížce
 * s bannerem nebyly díry (úvodní stránka). Na mobilu se neukazují.
 */
export function ListingGrid({ items, favorites, ads, fill }: { items: L[]; favorites?: Set<string>; ads?: GridAds | null; fill?: L[] }) {
  const entries = mixFeed(items, ads?.every ?? 0, ads?.banners.length ?? 0, ads?.start ?? 0, { offset: ads?.offset, limit: ads?.limit, trailing: ads?.trailing });
  const hasAd = entries.some((e) => e.kind === 'banner');
  const needMd = hasAd && fill ? gridFillCount(entries, 3) : 0;
  const needXl = hasAd && fill ? gridFillCount(entries, 4) : 0;
  const extra = (fill ?? []).slice(0, Math.max(needMd, needXl));
  return (
    <div className={`grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 ${ads ? 'grid-flow-row-dense' : ''}`}>
      {entries.map((e) => (e.kind === 'listing'
        ? <ListingCard key={e.item.id} l={e.item} priority={e.index < 4} favorite={favorites?.has(e.item.id)} />
        : <FeedBanner key={`ad-${e.slot}`} ad={ads!.banners[e.banner]} pool={ads!.banners} index={e.banner} />))}
      {extra.map((l, k) => (
        // display: contents – karta se chová jako běžná položka mřížky; viditelnost podle počtu sloupců
        <div key={`fill-${l.id}`} className={`hidden ${k < needMd ? 'md:contents' : ''} ${k < needXl ? 'xl:contents' : 'xl:hidden'}`} data-fill>
          <ListingCard l={l} favorite={favorites?.has(l.id)} />
        </div>
      ))}
    </div>
  );
}
