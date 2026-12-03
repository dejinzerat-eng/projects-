import { getMe } from '@/lib/api';
import { MyTickets } from '@/components/support/my-tickets';
import { BackButton } from '@/components/back-button';

export const metadata = { title: 'Podpora – moje dotazy', robots: { index: false } };

/** Moje dotazy na podporu: přihlášený vidí své dotazy, nepřihlášený ty napsané v tomto prohlížeči. docs/PODPORA.md */
export default async function Page() {
  const me = await getMe();
  return (
    <div className="container-x max-w-3xl py-6 sm:py-10">
      <BackButton fallback="/" className="mb-2" />
      <h1 className="h-display text-3xl font-bold">Podpora</h1>
      <p className="mt-2 text-[16px] text-muted">Vaše dotazy na zákaznickou podporu DEJINZERAT.cz, naše odpovědi a zprávy, které jsme vám poslali.</p>
      <MyTickets loggedIn={!!me} />
    </div>
  );
}
