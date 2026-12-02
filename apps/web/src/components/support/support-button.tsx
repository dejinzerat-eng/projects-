'use client';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { MessageCircleQuestion } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { SupportMe } from './support-panel';

/** Okno se načte až po prvním otevření – úvodní stránka zůstane rychlá. */
const SupportPanel = dynamic(() => import('./support-panel').then((m) => m.SupportPanel), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-x-0 bottom-0 z-[65] grid h-40 place-items-center rounded-t-3xl bg-surface shadow-pop md:inset-x-auto md:bottom-6 md:right-6 md:w-[400px] md:rounded-3xl" role="status">
      <span className="size-7 animate-spin rounded-full border-[3px] border-brand border-t-transparent" /><span className="sr-only">Načítám podporu…</span>
    </div>
  ),
});

/** Událost, kterou otevře okno Podpora jakékoli tlačítko na webu (patička, stránka Kontakt, Moje dotazy). */
export const SUPPORT_OPEN_EVENT = 'dej:support-open';
export function openSupport() { window.dispatchEvent(new Event(SUPPORT_OPEN_EVENT)); }

/** Stránky, kde plovoucí tlačítko nepatří (vlastní spodní lišta, psaní zpráv, administrace). Otevřít jde i tam z patičky. */
const HIDDEN = [/^\/admin/, /^\/pridat/, /^\/zpravy\//, /\/upravit$/, /^\/podpora/, /^\/potvrzeni-inzeratu/];

/**
 * Plovoucí tlačítko „Podpora“ vpravo dole (na mobilu nad spodní lištou) + okno s pomocníkem.
 * Otevře ho i odkaz s #podpora nebo událost SUPPORT_OPEN_EVENT. docs/PODPORA.md
 */
export function SupportButton({ me }: { me: SupportMe | null }) {
  const path = usePathname() ?? '/';
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = useCallback(() => { setLoaded(true); setOpen(true); }, []);
  useEffect(() => {
    const onHash = () => { if (location.hash === '#podpora') { show(); history.replaceState(null, '', location.pathname + location.search); } };
    onHash();
    window.addEventListener('hashchange', onHash);
    window.addEventListener(SUPPORT_OPEN_EVENT, show);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener(SUPPORT_OPEN_EVENT, show); };
  }, [show]);
  const hidden = HIDDEN.some((r) => r.test(path));
  return (
    <>
      {!hidden && !open && (
        <button
          type="button" onClick={show} aria-haspopup="dialog"
          className="support-fab fixed right-3 z-30 flex h-14 items-center gap-2 rounded-full bg-ink pl-4 pr-5 text-[16px] font-semibold text-paper shadow-pop transition active:scale-95 md:right-6"
        >
          <MessageCircleQuestion className="size-6 text-brand" aria-hidden /><span>Podpora</span>
        </button>
      )}
      {loaded && <SupportPanel open={open} onClose={() => setOpen(false)} me={me} page={path} />}
    </>
  );
}
