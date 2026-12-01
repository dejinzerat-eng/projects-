'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { MessageSettings } from './messages/message-settings';
import { useToast } from './toast';

/**
 * Nastavení účtu › E-maily od nás: souhlas s novinkami a nabídkami (obchodní sdělení) a upozornění na zprávy.
 * Důležitá provozní oznámení (změna podmínek, bezpečnost) chodí vždy. docs/HROMADNE-EMAILY.md
 */
export function NewsletterSetting() {
  const [on, setOn] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const toast = useToast();
  useEffect(() => {
    call<{ newsletter: boolean | null }>('/me/email-settings').then((r) => setOn(r.newsletter === true)).catch(() => setOn(false)).finally(() => setLoaded(true));
  }, []);
  async function toggle(v: boolean) {
    setOn(v);
    try { await call('/me/email-settings', 'PUT', { newsletter: v }); toast(v ? 'Novinky zapnuty. Děkujeme!' : 'Novinky vypnuty. Už vám je nebudeme posílat.'); }
    catch (e) { setOn(!v); toast((e as Error).message, 'error'); }
  }
  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-start gap-3 text-base">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" checked={!!on} disabled={!loaded} onChange={(e) => toggle(e.target.checked)} />
        <span><b>Chci dostávat novinky a nabídky DEJINZERAT.cz</b><span className="mt-0.5 block text-sm text-muted">Občas vám pošleme e-mail o nových funkcích a akcích. Odhlásit se můžete tady nebo odkazem v každém e-mailu.</span></span>
      </label>
      <MessageSettings />
      <p className="text-sm text-muted">Důležitá oznámení k vašemu účtu (například změnu podmínek nebo bezpečnostní upozornění) posíláme vždy, i bez zapnutých novinek.</p>
    </div>
  );
}
