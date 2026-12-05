'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isTrackedTrafficPath } from '@dej/shared';

/**
 * Vlastní měření návštěvnosti bez cookies (docs/NAVSTEVNOST.md). Při každém zobrazení veřejné stránky pošle na pozadí
 * krátkou zprávu do /api/stats/hit; server jen připočte jedničku do denních součtů. V prohlížeči se nic neukládá
 * (žádné cookies ani localStorage), proto nepotřebuje souhlas z cookie lišty.
 */

/** Ostré domény, na kterých se měří (náhledy Vercelu používají ostrou databázi, tam se měřit nesmí). Vypnutí: NEXT_PUBLIC_TRAFFIC=0. */
const HOSTS = (process.env.NEXT_PUBLIC_TRAFFIC_HOSTS ?? 'www.dejinzerat.cz,dejinzerat.cz').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
const OFF = process.env.NEXT_PUBLIC_TRAFFIC === '0';

let firstLoad = true;
let lastPath: string | null = null;

const twin = (h: string) => (h.startsWith('www.') ? h.slice(4) : `www.${h}`);

/** Doména předchozí stránky, jen když je cizí (z našeho webu = pokračování návštěvy, ne nový příchod). */
function externalReferrer(): { external: boolean; host: string } {
  const ref = document.referrer;
  if (!ref) return { external: true, host: '' };
  if (ref.startsWith('android-app://')) return { external: true, host: ref.split('/').slice(0, 3).join('/') };
  try {
    const h = new URL(ref).hostname.toLowerCase();
    const own = location.hostname.toLowerCase();
    if (h === own || h === twin(own)) return { external: false, host: '' };
    return { external: true, host: h };
  } catch { return { external: true, host: '' }; }
}

function navigationType(): string {
  try { return (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type ?? 'navigate'; } catch { return 'navigate'; }
}

export function TrafficTracker() {
  const pathname = usePathname() ?? '/';
  useEffect(() => {
    if (OFF || !HOSTS.includes(location.hostname.toLowerCase())) return;
    if (pathname === lastPath) return; // stejná stránka (např. dvojí spuštění ve vývojovém režimu)
    lastPath = pathname;
    const isFirst = firstLoad;
    firstLoad = false;
    if (!isTrackedTrafficPath(pathname)) return;

    // Nová návštěva = první stránka po příchodu zvenku. Obnovení stránky a tlačítko Zpět novou návštěvu nezakládají.
    const ref = isFirst ? externalReferrer() : { external: false, host: '' };
    const entry = isFirst && ref.external && navigationType() === 'navigate';
    const q = new URLSearchParams(location.search);
    const body: Record<string, string | number> = { p: pathname, e: entry ? 1 : 0 };
    if (entry) {
      if (ref.host) body.r = ref.host;
      for (const [k, name] of [['us', 'utm_source'], ['um', 'utm_medium'], ['uc', 'utm_campaign']] as const) {
        const v = q.get(name);
        if (v) body[k] = v.slice(0, 80);
      }
      if (q.has('gclid') || q.has('gbraid') || q.has('wbraid')) body.g = 1;
      if (q.has('fbclid')) body.f = 1;
    }
    if (navigator.maxTouchPoints > 1) body.t = 1;

    const json = JSON.stringify(body);
    try {
      if (navigator.sendBeacon?.('/api/stats/hit', new Blob([json], { type: 'application/json' }))) return;
    } catch { /* záložní cesta níže */ }
    fetch('/api/stats/hit', { method: 'POST', body: json, headers: { 'Content-Type': 'application/json' }, keepalive: true, credentials: 'include' }).catch(() => undefined);
  }, [pathname]);
  return null;
}
