import type { ActiveSeason, SeasonId } from '@dej/shared';
import { SeasonEffect } from './season-effect';

/** Témata s tmavým svátečním pásem (bílé písmo, bílý sníh). Ostatní jsou světlá (v tmavém režimu tmavá). */
const DARK_HERO: ReadonlySet<SeasonId> = new Set(['vanoce', 'silvestr', 'halloween']);

/**
 * 3D ilustrace svátečního pásu (Microsoft Fluent Emoji, MIT – public/img/sezona/LICENSE.txt).
 * Na telefonu dvě malé v horních rozích, na počítači tři větší po stranách hledání. Lehce se vznášejí (při „Omezit pohyb“ stojí).
 */
export function SeasonArt({ id, compact = false }: { id: SeasonId; compact?: boolean }) {
  const pos = compact
    ? ['left-2 top-2 size-10 -rotate-6', 'right-2 top-1.5 size-11 rotate-6', 'hidden']
    : ['left-[3%] top-2.5 size-12 -rotate-6 sm:size-14 lg:left-[1%] lg:top-auto lg:bottom-1 lg:size-[118px]',
      'right-[3%] top-2 size-12 rotate-6 sm:size-14 lg:right-[1.5%] lg:top-4 lg:size-[104px]',
      'hidden lg:block lg:right-[12%] lg:bottom-2 lg:size-16 -rotate-12'];
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 mx-auto max-w-[1180px]" aria-hidden>
      {pos.map((c, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- malé statické obrázky, bez optimalizace
        <img key={i} src={`/img/sezona/${id}-${i + 1}.webp`} alt="" width={192} height={192} loading="eager" decoding="async" className={`season-art ${c}`} />
      ))}
    </div>
  );
}

/** Úvodní pás úvodní stránky: bez svátku běžný bílý pruh, se svátkem barevný pás s ilustracemi a jemnou animací. */
export function HomeHero({ season, children }: { season: ActiveSeason | null; children: React.ReactNode }) {
  if (!season) return <section className="border-b border-line bg-surface">{children}</section>;
  return (
    <section className="season-hero" data-hero={season.id}>
      <SeasonArt id={season.id} />
      {season.effects === 'home' && <SeasonEffect effect={season.effect} scope="hero" onDark={DARK_HERO.has(season.id)} />}
      {children}
    </section>
  );
}
