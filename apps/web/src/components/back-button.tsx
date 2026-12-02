'use client';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState, type MouseEvent } from 'react';

/**
 * Decentní tlačítko „Zpět“ (docs/TLACITKO-ZPET.md).
 *
 * – Když uživatel přišel z jiné stránky NAŠEHO webu, vrátí ho přesně tam (router.back – zůstanou filtry,
 *   stránkování i pozice na stránce).
 * – Když přišel odjinud (Google, e-mail, záložka, nová karta), nevyhodí ho z webu, ale otevře logickou
 *   nadřazenou stránku `fallback` (např. podkategorii inzerátu).
 * Po stisku hned ukáže točící se kolečko místo šipky, dokud se stránka nezmění.
 */
export function BackButton({ fallback, label = 'Zpět', className = '' }: { fallback: string; label?: string; className?: string }) {
  const router = useRouter();
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [path]);
  useEffect(() => {
    if (!busy) return;
    const t = window.setTimeout(() => setBusy(false), 8000);
    return () => window.clearTimeout(t);
  }, [busy]);

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!canGoBackInApp()) return; // necháme <Link> otevřít nadřazenou stránku
    e.preventDefault();
    setBusy(true);
    router.back();
  }

  return (
    <Link href={fallback} onClick={onClick} className={`back-link ${className}`} data-back-button="">
      <BackIcon busy={busy} />
      <span>{label}</span>
    </Link>
  );
}

function BackIcon({ busy }: { busy: boolean }) {
  const { pending } = useLinkStatus();
  if (busy || pending) return <span role="status" aria-label="Načítám…" className="back-link-spin" />;
  return <ArrowLeft className="size-5" aria-hidden />;
}

const DEPTH_KEY = '__dejDepth';
let depth: number | null = null;

/** Je předchozí záznam v historii téhle karty stránka našeho webu? */
export function canGoBackInApp(): boolean {
  if (typeof window === 'undefined') return false;
  // Navigation API (Chrome, Edge, Android, nový Safari/Firefox): entries() obsahuje jen záznamy z našeho webu.
  if (hasNavigationApi()) return navigationIndex() > 0;
  // Starší prohlížeče: hloubka, kterou si zapisuje <BackTracker /> do history.state.
  const d = window.history.state?.[DEPTH_KEY];
  if (typeof d === 'number') return d > 0;
  return sameOriginReferrer();
}

type NavApi = { currentEntry?: { index: number } | null };
function navigationIndex() { return (window as unknown as { navigation?: NavApi }).navigation?.currentEntry?.index ?? -1; }
function hasNavigationApi() { return navigationIndex() >= 0; }

function sameOriginReferrer() {
  try { return !!document.referrer && new URL(document.referrer).origin === window.location.origin; } catch { return false; }
}

/**
 * Pro prohlížeče bez Navigation API: ke každému záznamu historie zapíše, kolikátá stránka našeho webu to je.
 * Vložené jednou v app/layout.tsx; nic nevykresluje.
 */
export function BackTracker() {
  const path = usePathname();
  useEffect(() => {
    if (hasNavigationApi()) return;
    const s = window.history.state ?? {};
    if (typeof s[DEPTH_KEY] === 'number') { depth = s[DEPTH_KEY]; return; }
    depth = depth === null ? (sameOriginReferrer() ? 1 : 0) : depth + 1;
    try { window.history.replaceState({ ...s, [DEPTH_KEY]: depth }, ''); } catch { /* */ }
  }, [path]);
  return null;
}
