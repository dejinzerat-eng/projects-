import Link from 'next/link';
import type { SeasonId } from '@dej/shared';
import { LOGO_PATH_A, LOGO_PATH_B, LOGO_PATH_D, LOGO_VIEWBOX } from './logo-paths';
import { CHRISTMAS_LOGO, LogoOrnament } from './season/logo-ornament';

/** Celé logo „DEJINZERAT.CZ“ (původní tvar z www.dejinzerat.cz). Barvy bere z tokenů --logo-a / --logo-b, takže funguje ve světlém i tmavém režimu. */
/** `season` přidá sváteční ozdobu (čepice na „D“ apod.) – kreslí se přes okraj loga, písmena zůstávají beze změny. */
export function Wordmark({ className = 'h-7 w-auto', title, season }: { className?: string; title?: string; season?: SeasonId | null }) {
  if (season === 'vanoce') return <ChristmasLogo className={className} title={title} />;
  return (
    <svg viewBox={LOGO_VIEWBOX} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} overflow={season ? 'visible' : undefined}>
      <path fill="var(--logo-a)" d={LOGO_PATH_A} />
      <path fill="var(--logo-b)" d={LOGO_PATH_B} />
      {season && <LogoOrnament season={season} />}
    </svg>
  );
}

/** Vánoční logo – obrázek od Kose (sníh, čepice, větvičky, dárek). Je vyšší než běžné logo, výšku určuje className. */
export function ChristmasLogo({ className, title }: { className?: string; title?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- statický obrázek s průhledným pozadím
    <img src={CHRISTMAS_LOGO.src} width={CHRISTMAS_LOGO.width} height={CHRISTMAS_LOGO.height} alt={title ?? ''} aria-hidden={title ? undefined : true}
      fetchPriority="high" decoding="async" className={`season-ornament ${className ?? ''}`} />
  );
}

/** Ikona: písmeno „D“ z loga na barevné dlaždici (stejná jako ikona v prohlížeči). */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="15" fill="var(--logo-a)" />
      <path fill="#fff" transform="translate(32 32) scale(1.08) translate(-16.45 -31.65)" d={LOGO_PATH_D} />
    </svg>
  );
}

export function Logo({ season }: { season?: SeasonId | null }) {
  return (
    <Link href="/" className={`flex shrink-0 items-center ${season && season !== 'vanoce' ? 'mr-7 sm:mr-8' : ''}`} aria-label="DEJINZERAT.cz – úvodní stránka">
      <Wordmark className={season === 'vanoce' ? 'h-[46px] w-auto sm:h-14' : 'h-[22px] w-auto sm:h-7'} season={season} />
    </Link>
  );
}
