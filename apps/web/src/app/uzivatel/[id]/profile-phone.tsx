'use client';
import { Phone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { call } from '@/lib/client';
import { useToast } from '@/components/toast';

/** „Zobrazit telefon“ v profilu firmy – stejně jako u inzerátu jen pro přihlášené (ochrana čísla před roboty). */
export function ProfilePhone({ userId, loggedIn }: { userId: string; loggedIn: boolean }) {
  const [phone, setPhone] = useState<string | null>(null);
  const router = useRouter(); const toast = useToast();
  async function reveal() {
    if (!loggedIn) return router.push(`/prihlaseni?zpet=${encodeURIComponent(location.pathname)}`);
    try { setPhone((await call<{ phone: string }>(`/users/${userId}/phone`)).phone); } catch (err) { toast((err as Error).message, 'error'); }
  }
  return phone
    ? <a href={`tel:${phone.replace(/\s/g, '')}`} className="btn btn-outline w-full"><Phone className="size-4" />{phone}</a>
    : <button type="button" onClick={reveal} className="btn btn-outline w-full"><Phone className="size-4" />Zobrazit telefon</button>;
}
