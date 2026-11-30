'use client';
import { useState } from 'react';
import { ListingGrid } from '@/components/listing-card';
import { useToast } from '@/components/toast';
import { call } from '@/lib/client';
import type { ListingCard } from '@/lib/types';

interface Page { items: ListingCard[]; page: number; pages: number; total: number }

/** Aktivní nabídky prodejce po stránkách (autobazar / realitní kancelář jich má i stovky). */
export function ActiveListings({ userId, initial, total, pages, favorites }: { userId: string; initial: ListingCard[]; total: number; pages: number; favorites: string[] }) {
  const [items, setItems] = useState(initial);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (!items.length) return <p className="text-muted">Žádné aktivní inzeráty.</p>;

  async function more() {
    setBusy(true);
    try {
      const r = await call<Page>(`/users/${userId}/listings?page=${page + 1}`);
      setItems((cur) => [...cur, ...r.items.filter((x) => !cur.some((c) => c.id === x.id))]);
      setPage(r.page);
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <ListingGrid items={items} favorites={new Set(favorites)} />
      {page < pages && items.length < total && (
        <div className="text-center">
          <button type="button" onClick={more} disabled={busy} className="btn btn-outline">{busy ? 'Načítám…' : `Zobrazit další (${total - items.length})`}</button>
        </div>
      )}
    </div>
  );
}
