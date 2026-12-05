'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { AHREFS_KEY, AHREFS_SRC, cleanLocation, cleanReferrer, isProductionHost, isTrackedPath } from '@/lib/ahrefs';
import { SITE } from '@/lib/seo';

type AhrefsWindow = Window & { AhrefsAnalytics?: { sendEvent: (name: string) => void } };

let script: HTMLScriptElement | null = null;
let loaded = false;
let pending = false;

/** Skript se vloží jednou. Zobrazení stránek posíláme sami, aby šla adresa vždy očištěná (viz lib/ahrefs.ts). */
function ensureScript() {
  if (script) return script;
  const s = document.createElement('script');
  s.src = AHREFS_SRC;
  s.async = true;
  s.setAttribute('data-key', AHREFS_KEY);
  s.setAttribute('data-no-pageview-on-load', '');
  s.setAttribute('data-no-pageview-auto', '');
  s.addEventListener('load', () => { loaded = true; if (pending) sendPageview(); });
  document.head.appendChild(s);
  return (script = s);
}

function sendPageview() {
  const api = (window as AhrefsWindow).AhrefsAnalytics;
  if (!loaded || !api) { pending = true; return; }
  pending = false;
  api.sendEvent('pageview');
}

/** Předchozí adresa z našeho webu může nést tajný klíč z e-mailu (?token=…): skript Ahrefsu ji uvidí bez parametrů. */
function hideReferrerParams() {
  const clean = cleanReferrer(document.referrer, location.origin);
  if (clean !== document.referrer) Object.defineProperty(document, 'referrer', { configurable: true, get: () => clean });
}

/** Ahrefs Web Analytics (bez cookies) – jen ostrý web a veřejné stránky. docs/AHREFS-ANALYTICS.md */
export function AhrefsAnalytics() {
  const pathname = usePathname() ?? '/';
  useEffect(() => {
    if (!AHREFS_KEY || !isProductionHost(location.hostname, SITE)) return;
    if (!isTrackedPath(pathname)) {
      // Na neměřené stránce (např. po přechodu do administrace) skript kliknutí a formuláře zahodí: bez klíče nic neodešle.
      script?.removeAttribute('data-key');
      pending = false;
      return;
    }
    const s = ensureScript();
    s.setAttribute('data-key', AHREFS_KEY);
    s.setAttribute('data-page-location', cleanLocation(pathname, location.search));
    hideReferrerParams();
    sendPageview();
  }, [pathname]);
  return null;
}
