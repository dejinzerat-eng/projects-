'use client';
import { ArrowUp, Sparkles, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { call } from '@/lib/client';
import { useAct } from './dialog';

/** Na kolik dní se topování / zvýraznění zapne. */
export const PROMOTE_DAYS = 7;

const active = (v: string | null | undefined) => !!v && new Date(v) > new Date();
const date = (v: string) => new Date(v).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' });

/**
 * Přepínače Topování a Zvýraznění (zapnout na 7 dní / vypnout) a tlačítko Posunout.
 * Používá je seznam Inzeráty v administraci i panel „Administrace“ na stránce inzerátu.
 * Důvod se neptá – akce se zapíše do auditního logu.
 */
export function PromoteSwitches({ id, topUntil, highlightedUntil }: { id: string; topUntil: string | null; highlightedUntil: string | null }) {
  const act = useAct();
  const send = (body: Record<string, unknown>, ok: string) => act(() => call(`/admin/listings/${id}/promote`, 'POST', body), ok);
  const isTop = active(topUntil), isHighlighted = active(highlightedUntil);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Switch on={isTop} icon={<Zap className="size-4" />} label="Topování" until={isTop ? topUntil! : null}
        onToggle={() => (isTop ? send({ topDays: 0 }, 'Topování vypnuto') : send({ topDays: PROMOTE_DAYS }, `Topování zapnuto na ${PROMOTE_DAYS} dní`))} />
      <Switch on={isHighlighted} icon={<Sparkles className="size-4" />} label="Zvýraznění" until={isHighlighted ? highlightedUntil! : null}
        onToggle={() => (isHighlighted ? send({ highlightDays: 0 }, 'Zvýraznění vypnuto') : send({ highlightDays: PROMOTE_DAYS }, `Zvýraznění zapnuto na ${PROMOTE_DAYS} dní`))} />
      <button type="button" onClick={() => send({ bump: true }, 'Posunuto na začátek')} className="btn btn-outline btn-sm"><ArrowUp className="size-4" />Posunout</button>
    </div>
  );
}

/** Přepínač vypadá jako vypínač: zelený = zapnuto (s datem konce), šedý = vypnuto. */
function Switch({ on, icon, label, until, onToggle }: { on: boolean; icon: ReactNode; label: string; until: string | null; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle}
      title={on ? `Kliknutím ${label.toLowerCase()} vypnete` : `Kliknutím ${label.toLowerCase()} zapnete na ${PROMOTE_DAYS} dní`}
      className={`inline-flex h-9 items-center gap-2 rounded-full border pl-3 pr-1.5 text-sm font-medium transition-colors ${on ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface text-ink-2 hover:border-ink-2'}`}>
      <span className={on ? 'text-brand' : 'text-muted'}>{icon}</span>
      <span>{label}{on && until ? <span className="font-normal text-muted"> do {date(until)}</span> : null}</span>
      <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-brand' : 'bg-line'}`} aria-hidden="true">
        <span className={`size-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
      <span className="sr-only">{on ? 'zapnuto' : 'vypnuto'}</span>
    </button>
  );
}
