'use client';
import { CheckCircle2, MailX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { call } from '@/lib/client';

/** Stránka /odhlaseni-novinek: jedno velké tlačítko, po odhlášení možnost vrátit to zpět. docs/HROMADNE-EMAILY.md */
export function UnsubscribeBox({ token }: { token: string }) {
  const [state, setState] = useState<{ newsletter: boolean; email: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sample = token === 'ZKOUSKA';
  const go = async (subscribe: boolean) => {
    setBusy(true); setError(null);
    try { setState(await call<{ newsletter: boolean; email: string }>(subscribe ? '/newsletter/subscribe' : '/newsletter/unsubscribe', 'POST', { t: token })); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  if (sample) return <p className="text-center text-base text-ink-2">Tohle je odkaz ze zkušebního e-mailu, nic se neodhlásí. Skutečný odkaz dostane každý příjemce svůj.</p>;
  if (!token) return <p className="text-center text-base text-ink-2">Odkaz je neúplný. Odběr novinek vypnete i v <Link href="/muj-ucet/nastaveni#emaily" className="font-semibold text-brand-ink underline">Nastavení účtu</Link>.</p>;
  return (
    <div className="flex flex-col items-center gap-4 text-center" aria-live="polite">
      {state && !state.newsletter ? (
        <>
          <CheckCircle2 className="size-12 text-brand" />
          <p className="text-lg font-semibold">Hotovo, novinky vám už posílat nebudeme.</p>
          <p className="text-base text-muted">Adresa {state.email}. Důležitá oznámení k účtu (např. změnu podmínek) vám pošleme i dál.</p>
          <button type="button" className="btn btn-outline h-auto min-h-11 whitespace-normal py-2.5" disabled={busy} onClick={() => go(true)}>{busy ? 'Ukládám…' : 'Odhlásil(a) jsem se omylem, chci novinky dál'}</button>
        </>
      ) : state?.newsletter ? (
        <>
          <CheckCircle2 className="size-12 text-brand" />
          <p className="text-lg font-semibold">Novinky jsme vám zase zapnuli. Děkujeme!</p>
          <Link href="/" className="btn btn-primary">Na úvodní stránku</Link>
        </>
      ) : (
        <>
          <MailX className="size-12 text-muted" />
          <p className="text-base text-ink-2">Už nechcete dostávat novinky a nabídky DEJINZERAT.cz e-mailem?</p>
          <button type="button" className="btn btn-primary btn-lg w-full" disabled={busy} onClick={() => go(false)}>{busy ? 'Odhlašuji…' : 'Odhlásit z novinek'}</button>
        </>
      )}
      {error && <p role="alert" className="w-full rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
      <p className="text-sm text-muted">Všechna nastavení e-mailů najdete v <Link href="/muj-ucet/nastaveni#emaily" className="underline">Nastavení účtu</Link>.</p>
    </div>
  );
}
