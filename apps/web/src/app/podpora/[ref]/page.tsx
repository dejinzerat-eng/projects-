import { TicketThread } from '@/components/support/ticket-thread';

export const metadata = { title: 'Dotaz na podporu', robots: { index: false } };

/** Jeden dotaz na podporu (z odkazu v e-mailu s ?k=…, nebo přihlášený vlastník). */
export default async function Page({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ k?: string }> }) {
  const [{ ref }, { k }] = await Promise.all([params, searchParams]);
  return <div className="container-x max-w-3xl py-6 sm:py-10"><TicketThread ticketRef={ref} accessKey={k ?? null} /></div>;
}
