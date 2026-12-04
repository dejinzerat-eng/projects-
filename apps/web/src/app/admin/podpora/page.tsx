import Link from 'next/link';
import { LinkPending } from '@/components/admin/link-pending';
import { TeamMessageButton } from '@/components/admin/team-message';
import { SupportFaqEditor, SupportInbox, SupportTicketDetail, type SupportDetail, type SupportList } from '@/components/admin/support';
import { api } from '@/lib/api';
import { access, NoAccess } from '../_access';

export const metadata = { title: 'Podpora' };

type SP = { stav?: string; q?: string; strana?: string; dotaz?: string; tab?: string };

/** Administrace › Podpora: dotazy z okna Podpora na webu a rychlé odpovědi pomocníka. docs/PODPORA.md */
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await access('support.handle')).ok) return <NoAccess />;
  const sp = await searchParams;
  const faqTab = sp.tab === 'odpovedi';
  const qs = new URLSearchParams({ ...(sp.stav ? { stav: sp.stav } : {}), ...(sp.q ? { q: sp.q } : {}), ...(sp.strana ? { strana: sp.strana } : {}) }).toString();
  const [list, detail] = await Promise.all([
    faqTab ? null : api<SupportList>(`/admin/support${qs ? `?${qs}` : ''}`),
    sp.dotaz ? api<SupportDetail>(`/admin/support/${encodeURIComponent(sp.dotaz)}`).catch(() => null) : null,
  ]);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="h-display text-3xl font-bold">Podpora</h1>
        {/* Nová zpráva konkrétnímu uživateli podle e-mailu (docs/ZPRAVY-OD-ADMINISTRACE.md) */}
        <TeamMessageButton label="Napsat uživateli" className="btn btn-primary" />
      </div>
      <p className="mb-5 max-w-3xl text-base text-muted">
        Dotazy, které lidé napsali v okně „Podpora“ na webu, a zprávy, které jsme uživatelům poslali my (tlačítko „Napsat uživateli“, nebo „Napsat zprávu“ u uživatele či inzerátu).
        Odpověď se uloží k dotazu, uživateli přijde e-mailem a uvidí ji i na webu. V záložce Rychlé odpovědi upravíte otázky, na které okno Podpora odpoví samo.
      </p>
      <nav className="mb-5 flex gap-2" aria-label="Části podpory">
        <Link href="/admin/podpora" className={`chip ${faqTab ? '' : 'chip-active'}`} aria-current={faqTab ? undefined : 'page'}>Dotazy<LinkPending /></Link>
        <Link href="/admin/podpora?tab=odpovedi" className={`chip ${faqTab ? 'chip-active' : ''}`} aria-current={faqTab ? 'page' : undefined}>Rychlé odpovědi<LinkPending /></Link>
      </nav>
      {faqTab ? <SupportFaqEditor /> : detail ? <SupportTicketDetail initial={detail} back={qs ? `/admin/podpora?${qs}` : '/admin/podpora'} /> : sp.dotaz ? <p className="card p-6">Dotaz nenalezen – možná už byl smazán.</p> : <SupportInbox data={list!} q={sp.q ?? ''} />}
    </div>
  );
}
