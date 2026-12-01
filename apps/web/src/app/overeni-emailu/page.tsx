import Link from 'next/link';
import { CheckCircle2, XCircle } from 'lucide-react';
import { EmailChangeConfirm } from '@/components/auth-forms';
import { AuthShell } from '@/components/auth-shell';
import { api } from '@/lib/api';

export const metadata = { title: 'Ověření e-mailu', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; zmena?: string }> }) {
  const { token, zmena } = await searchParams;
  // změna e-mailu se potvrzuje až tlačítkem (POST), ne pouhým otevřením odkazu
  if (zmena === '1') return <AuthShell title="Potvrzení nového e-mailu"><EmailChangeConfirm token={token ?? ''} /></AuthShell>;
  const res = await api<{ already?: boolean }>(`/auth/verify-email?token=${encodeURIComponent(token ?? '')}`, { auth: false }).catch(() => null);
  const ok = !!res;
  return (
    <AuthShell title={ok ? 'E-mail ověřen' : 'Odkaz nefunguje'}>
      <div className="flex flex-col items-center gap-4 text-center">
        {ok ? <CheckCircle2 className="size-12 text-trust" /> : <XCircle className="size-12 text-danger" />}
        <p className="text-ink-2">{ok ? (res?.already ? 'Váš e-mail už je ověřený. Není potřeba nic dalšího dělat.' : 'Děkujeme, váš e-mail je ověřený.') : 'Odkaz je neplatný nebo vypršel. Nový si můžete poslat v nastavení účtu.'}</p>
        <Link href={ok ? '/' : '/muj-ucet/nastaveni'} className="btn btn-primary">{ok ? 'Pokračovat' : 'Nastavení účtu'}</Link>
      </div>
    </AuthShell>
  );
}
