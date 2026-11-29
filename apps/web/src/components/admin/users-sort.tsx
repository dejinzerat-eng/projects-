'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

const USER_SORT_LABEL = {
  nejnovejsi: 'Nejnovější registrace',
  nejstarsi: 'Nejstarší registrace',
  aktivita: 'Naposledy aktivní',
  inzeraty: 'Nejvíc inzerátů',
  jmeno: 'Jméno A–Z',
} as const;

/** Volba řazení seznamu uživatelů; zachová filtr i hledání, vrátí na první stranu. */
export function UsersSort({ value }: { value: string }) {
  const sp = useSearchParams()!; const router = useRouter(); const path = usePathname()!;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Řadit:</span>
      <select aria-label="Řazení uživatelů" className="input h-9 w-auto py-0 text-sm" value={value} onChange={(e) => {
        const u = new URLSearchParams(sp.toString());
        if (e.target.value === 'nejnovejsi') u.delete('razeni'); else u.set('razeni', e.target.value);
        u.delete('strana');
        router.push(`${path}${u.size ? `?${u}` : ''}`, { scroll: false });
      }}>
        {Object.entries(USER_SORT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}
