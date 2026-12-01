'use client';
import { useLinkStatus } from 'next/link';

/**
 * Vložte dovnitř <Link>: po klepnutí hned ukáže točící se kolečko, dokud se nová stránka nenačte.
 * Admin na mobilu tak vidí, že stisk zabral, i když serveru chvíli trvá odpověď (docs/MOBIL-CITELNOST.md).
 */
export function LinkPending({ label = 'Načítám…' }: { label?: string }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span role="status" className="inline-flex items-center gap-1.5">
      <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
