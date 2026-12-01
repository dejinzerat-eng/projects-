import { UnsubscribeBox } from '@/components/unsubscribe-box';
import { AuthShell } from '@/components/auth-shell';

export const metadata = { title: 'Odhlášení z novinek', robots: { index: false } };

/** Odkaz „Odhlásit z novinek“ z hromadného e-mailu. Odhlásí až tlačítko (ne samotné otevření – odkazy otevírají i antiviry). */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return <AuthShell title="Odhlášení z novinek"><UnsubscribeBox token={t ?? ''} /></AuthShell>;
}
