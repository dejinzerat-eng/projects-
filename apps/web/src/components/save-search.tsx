'use client';
import { BellPlus, BellRing, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SearchParams } from '@dej/shared';
import { call } from '@/lib/client';
import { useToast } from './toast';

/** Hlídání hledání. `savedId` = ID už uloženého stejného hledání (z načtení na serveru) – druhé kliknutí hlídání zruší. */
export function SaveSearch({ params, label, savedId = null }: { params: SearchParams; label: string; savedId?: string | null }) {
  const [id, setId] = useState(savedId);
  const [busy, setBusy] = useState(false);
  const toast = useToast(); const router = useRouter();
  async function toggle() {
    setBusy(true);
    try {
      if (id) {
        await call(`/me/saved-searches/${id}`, 'DELETE');
        setId(null); toast('Hlídání zrušeno.');
      } else {
        const { page: _p, sort: _s, ...query } = params;
        const r = await call<{ id: string }>('/me/saved-searches', 'POST', { name: label, query, notify: true });
        setId(r.id); toast('Hledání uloženo. Pošleme vám upozornění na nové inzeráty.');
      }
    } catch (e) {
      if ((e as Error).message.includes('přihlásit')) router.push(`/prihlaseni?zpet=${encodeURIComponent(location.pathname + location.search)}`);
      else toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  }
  // Jen ikona zvonku (Kos 2026-12-05) – popis má v aria-label a title; 44 px na telefonu, při čekání se točí kolečko
  const text = id ? 'Hlídáte – kliknutím hlídání zrušíte' : 'Hlídat nové inzeráty';
  return (
    <button onClick={toggle} disabled={busy} aria-busy={busy} aria-pressed={!!id} aria-label="Hlídat nové inzeráty" title={text}
      className={`btn btn-sm w-11 shrink-0 px-0 sm:w-9 ${id ? 'border border-brand bg-brand-soft text-brand-ink' : 'btn-outline'}`}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : id ? <BellRing className="size-4 text-brand" aria-hidden /> : <BellPlus className="size-4" aria-hidden />}
    </button>
  );
}
