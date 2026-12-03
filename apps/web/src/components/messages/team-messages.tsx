import Link from 'next/link';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import { ago } from '@/lib/format';

/** Vlákno v Podpoře, jak ho vrací GET /support/tickets. */
export interface TeamThread { ref: string; topic: string; status: string; lastMessageAt: string; unread: boolean; preview: string; fromTeam?: boolean; subject?: string | null }

/**
 * Zprávy od týmu DEJINZERAT.cz nahoře ve Zprávách: vlákna, která začala administrace, a nepřečtené odpovědi podpory.
 * Otevřou se na /podpora/[číslo], kde jde i odpovědět. docs/ZPRAVY-OD-ADMINISTRACE.md
 */
export function TeamMessages({ items }: { items: TeamThread[] }) {
  const rows = items.filter((t) => t.fromTeam || t.unread).slice(0, 10);
  if (!rows.length) return null;
  return (
    <section className="card mb-4 overflow-hidden" aria-labelledby="team-msg-h">
      <h2 id="team-msg-h" className="flex items-center gap-2 border-b border-line bg-brand-soft/60 px-4 py-3 text-[16px] font-bold text-brand-ink">
        <ShieldCheck className="size-5" aria-hidden />Zprávy od DEJINZERAT.cz
      </h2>
      <ul className="divide-y divide-line">
        {rows.map((t) => (
          <li key={t.ref}>
            <Link href={`/podpora/${t.ref}`} className="flex min-h-16 items-center gap-3 p-4 transition hover:bg-surface-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`truncate text-[16px] ${t.unread ? 'font-bold' : 'font-semibold'}`}>{t.subject || (t.fromTeam ? 'Zpráva od DEJINZERAT.cz' : `Odpověď podpory na dotaz ${t.ref}`)}</span>
                  <span className="shrink-0 text-xs text-muted">{ago(t.lastMessageAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`truncate text-[15px] ${t.unread ? 'font-semibold text-ink' : 'text-muted'}`}>{t.preview}</span>
                  {t.unread && <span className="ml-auto shrink-0 rounded-full bg-brand px-2 text-xs font-bold text-white">Nová</span>}
                </div>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
