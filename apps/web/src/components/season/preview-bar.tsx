'use client';
import { Eye, X } from 'lucide-react';
import { useState } from 'react';

export const SEASON_PREVIEW_COOKIE = 'dej_vzhled';

/** Zapne náhled tématu jen v tomto prohlížeči (na hodinu). `zadny` = náhled běžného vzhledu. */
export function setSeasonPreview(id: string | null) {
  document.cookie = id ? `${SEASON_PREVIEW_COOKIE}=${id}; path=/; max-age=3600; samesite=lax` : `${SEASON_PREVIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/** Lišta „Prohlížíte náhled vzhledu…“ – vidí ji jen ten, kdo si náhled zapnul v administraci. */
export function SeasonPreviewBar({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[45] mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-ink py-2 pl-4 pr-2 text-[15px] text-paper shadow-lg md:bottom-5">
      <Eye className="size-5 shrink-0" />
      <span className="min-w-0 flex-1 leading-snug">Náhled vzhledu <strong>{label}</strong> – vidíte jen vy</span>
      <button type="button" disabled={busy} onClick={() => { setBusy(true); setSeasonPreview(null); window.location.reload(); }} className="btn btn-sm h-11 shrink-0 bg-paper/15 px-3 text-paper hover:bg-paper/25">
        <X className="size-4" />Ukončit
      </button>
    </div>
  );
}
