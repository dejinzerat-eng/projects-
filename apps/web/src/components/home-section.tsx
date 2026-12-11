import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

/**
 * Sekce hlavní stránky: nadpis, volitelný podtitulek a odkaz „Zobrazit vše“. `compact` = menší odstup shora (sekce hned pod úvodem).
 * `hideTitle` = nadpis není vidět (šetří místo, hlavně na mobilu), ale zůstává pro čtečky obrazovky (sr-only) – docs/UVODNI-STRANKA.md.
 */
export function HomeSection({ id, title, subtitle, href, compact, hideTitle, children }: { id: string; title: string; subtitle?: React.ReactNode; href?: string; compact?: boolean; hideTitle?: boolean; children: React.ReactNode }) {
  if (hideTitle) {
    return (
      <section className="container-x pt-4 sm:pt-5" aria-labelledby={id}>
        <h2 id={id} className="sr-only">{title}</h2>
        {children}
      </section>
    );
  }
  return (
    <section className={`container-x ${compact ? 'pt-6' : 'pt-12 sm:pt-16'}`} aria-labelledby={id}>
      <div className={`${compact ? 'mb-4' : 'mb-5'} flex items-end justify-between gap-4`}>
        <div className="min-w-0">
          <h2 id={id} className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
          {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
        </div>
        {href && <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted hover:text-ink">Zobrazit vše<ArrowRight className="size-4" /></Link>}
      </div>
      {children}
    </section>
  );
}
