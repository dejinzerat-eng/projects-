import type { ActiveSeason, SeasonId } from '@dej/shared';
import { SeasonEffect } from './season-effect';

/**
 * Sváteční vzhled = jen jemné detaily (Kos 2. 12. 2026: „design jenom detailů a decentní“). Úvodní pás zůstává bílý
 * (v tmavém režimu tmavý) se stejným písmem a tlačítky; přibude jen slabé barevné světlo v rozích, malé přání
 * a na počítači dvě drobné 3D ilustrace po stranách (Microsoft Fluent Emoji, MIT – public/img/sezona/LICENSE.txt).
 */
export function SeasonArt({ id, compact = false }: { id: SeasonId; compact?: boolean }) {
  const pos = compact
    ? ['left-2 bottom-2 size-7 -rotate-6', 'right-2 top-2 size-7 rotate-6']
    : ['left-[2%] top-1/2 -mt-9 size-[72px] -rotate-6', 'right-[2%] top-1/2 -mt-8 size-16 rotate-6'];
  return (
    <div className={`pointer-events-none absolute inset-0 -z-10 mx-auto max-w-[1240px] ${compact ? '' : 'hidden lg:block'}`} aria-hidden>
      {pos.map((c, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- malé statické obrázky, bez optimalizace
        <img key={i} src={`/img/sezona/${id}-${i + 2}.webp`} alt="" width={192} height={192} loading="eager" decoding="async" className={`season-art ${c}`} />
      ))}
    </div>
  );
}

/** Malá ilustrace před přáním (hlavní obrázek tématu: stromeček, šampaňské, srdce…). */
export function SeasonIcon({ id, className = 'size-6' }: { id: SeasonId; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- malý statický obrázek
  return <img src={`/img/sezona/${id}-1.webp`} alt="" width={48} height={48} decoding="async" className={`season-icon shrink-0 ${className}`} aria-hidden />;
}

/** Úvodní pás úvodní stránky: bez svátku běžný bílý pruh, se svátkem tentýž pruh s jemnými detaily. */
export function HomeHero({ season, children }: { season: ActiveSeason | null; children: React.ReactNode }) {
  if (!season) return <section className="border-b border-line bg-surface">{children}</section>;
  return (
    <section className="season-hero border-b border-line" data-hero={season.id}>
      <SeasonArt id={season.id} />
      {season.effects === 'home' && <SeasonEffect effect={season.effect} scope="hero" />}
      {children}
    </section>
  );
}

/** Motiv vpravo dole v patičce (Kos 2. 12. 2026: „úplně dole s pravé strany na pozadí taky něco o tom“). */
export function SeasonScene({ id }: { id: SeasonId }) {
  const imgs = [
    { n: 1, c: 'right-[14px] bottom-[6px] size-[104px]' },
    { n: 2, c: 'right-[112px] bottom-[4px] size-[60px] -rotate-6' },
    { n: 3, c: 'right-[158px] bottom-[50px] size-[42px] rotate-6' },
  ];
  return (
    <div className="season-scene origin-bottom-right scale-[.8] sm:scale-100" aria-hidden>
      {imgs.map((i) => (
        // eslint-disable-next-line @next/next/no-img-element -- malé statické obrázky
        <img key={i.n} src={`/img/sezona/${id}-${i.n}.webp`} alt="" width={192} height={192} loading="lazy" decoding="async" className={i.c} />
      ))}
    </div>
  );
}
