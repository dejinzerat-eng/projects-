'use client';
import Link from 'next/link';
import Script from 'next/script';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { PARTNER_KINDS, type PartnerKind } from '@dej/shared';
import { call } from '@/lib/client';

type Receipt = { ref: string; updated: boolean };
type Field = 'companyName' | 'companyId' | 'contactName' | 'email' | 'phone' | 'website' | 'feedUrl' | 'city' | 'listingCount' | 'note';

/** Přihláška autobazaru / realitní kanceláře se XML feedem – funguje bez přihlášení. Postup: docs/PRIHLASKA-PARTNERU.md */
export function PartnerApplyForm({ kind, captchaSiteKey, email = '' }: { kind: PartnerKind; captchaSiteKey?: string | null; email?: string }) {
  const k = PARTNER_KINDS[kind];
  const [f, setF] = useState<Record<Field, string>>({ companyName: '', companyId: '', contactName: '', email, phone: '', website: '', feedUrl: '', city: '', listingCount: '', note: '' });
  const [noFeed, setNoFeed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [hidePhone, setHidePhone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Receipt | null>(null);
  const set = (key: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [key]: e.target.value });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null); setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      const captcha = (form.get('cf-turnstile-response') as string | null) ?? undefined;
      const count = Number(f.listingCount.replace(/\D/g, ''));
      setDone(await call<Receipt>('/partner-applications', 'POST', {
        kind, ...f, listingCount: f.listingCount.trim() && Number.isFinite(count) ? count : null, noFeed, hidePhone, consent, captcha, fax: (form.get('fax') as string) || undefined,
      }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError((err as Error).message);
      (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
    } finally { setBusy(false); }
  }

  if (done) {
    return (
      <div className="card p-6 sm:p-8" role="status">
        <CheckCircle2 className="size-10 text-brand" />
        <h2 className="mt-3 text-xl font-bold">{done.updated ? 'Přihlášku jsme aktualizovali' : 'Děkujeme, přihlášku jsme přijali'}</h2>
        <p className="mt-2 text-ink-2">Číslo přihlášky:</p>
        <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider">{done.ref}</p>
        <p className="mt-4 text-ink-2">
          {noFeed
            ? 'Ozveme se vám a domluvíme, jak nabídky přenést.'
            : `Feed zkontrolujeme a po schválení vám pošleme e-mail s přístupem k firemnímu účtu. ${k.stock[0].toUpperCase()}${k.stock.slice(1)} se pak načtou automaticky, obvykle do 24 hodin.`}
          {' '}Potvrzení jsme poslali na {f.email.trim()}.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/kategorie/${k.category}`} className="btn btn-primary">Zpět do kategorie</Link>
          <Link href={k.listPath} className="btn btn-outline">{k.plural} na DEJINZERAT.cz</Link>
        </div>
      </div>
    );
  }

  return (
    <form className="card space-y-5 p-5 sm:p-7" onSubmit={submit} noValidate aria-label={`Přihláška – ${k.accusative}`}>
      <fieldset className="space-y-4">
        <legend className="text-lg font-bold">Firma</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pa-company">Název firmy</label>
            <input id="pa-company" required autoComplete="organization" maxLength={120} className="input" placeholder={k.example} value={f.companyName} onChange={set('companyName')} />
          </div>
          <div>
            <label className="label" htmlFor="pa-ico">IČO</label>
            <input id="pa-ico" required inputMode="numeric" maxLength={12} className="input" placeholder="12345678" value={f.companyId} onChange={set('companyId')} />
          </div>
          <div>
            <label className="label" htmlFor="pa-city">Město (nepovinné)</label>
            <input id="pa-city" autoComplete="address-level2" maxLength={80} className="input" placeholder="Např. Brno" value={f.city} onChange={set('city')} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pa-web">Web firmy (nepovinné)</label>
            <input id="pa-web" inputMode="url" autoComplete="url" maxLength={300} className="input" placeholder="www.vasefirma.cz" value={f.website} onChange={set('website')} />
          </div>
        </div>
      </fieldset>

      <hr className="border-line" />
      <fieldset className="space-y-4">
        <legend className="text-lg font-bold">Kontaktní osoba</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pa-name">Jméno a příjmení</label>
            <input id="pa-name" required autoComplete="name" maxLength={80} className="input" value={f.contactName} onChange={set('contactName')} />
          </div>
          <div>
            <label className="label" htmlFor="pa-email">E-mail</label>
            <input id="pa-email" type="email" required autoComplete="email" className="input" value={f.email} onChange={set('email')} />
            <p className="mt-1.5 text-xs text-muted">Pod tímto e-mailem vznikne firemní účet.</p>
          </div>
          <div>
            <label className="label" htmlFor="pa-phone">Telefon</label>
            <input id="pa-phone" type="tel" required autoComplete="tel" className="input" placeholder="777 123 456" value={f.phone} onChange={set('phone')} />
            <p className="mt-1.5 text-xs text-muted">Zákazníci ho uvidí u vašich nabídek a v profilu firmy.</p>
          </div>
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" checked={hidePhone} onChange={(e) => setHidePhone(e.target.checked)} />
          <span>
            <span className="font-semibold">Neukazovat telefon</span>
            <span className="mt-0.5 block text-sm text-muted">Zákazníci vám napíšou přes zprávy na DEJINZERAT.cz, telefon použijeme jen pro domluvu s vámi.</span>
          </span>
        </label>
      </fieldset>

      <hr className="border-line" />
      <fieldset className="space-y-4">
        <legend className="text-lg font-bold">Vaše nabídka ({k.stock})</legend>
        <div>
          <label className="label" htmlFor="pa-feed">Odkaz na XML feed</label>
          <input id="pa-feed" type="url" inputMode="url" required={!noFeed} disabled={noFeed} className="input disabled:opacity-50" placeholder="https://www.vasefirma.cz/export/nabidka.xml" value={f.feedUrl} onChange={set('feedUrl')} aria-describedby="pa-feed-hint" />
          <p id="pa-feed-hint" className="mt-1.5 text-xs text-muted">Stačí export, který už posíláte na jiné portály nebo srovnávače. Odkaz vám dá váš {kind === 'AUTO' ? 'autobazarový' : 'realitní'} program nebo správce webu.</p>
        </div>
        <label className="flex items-start gap-3 text-sm text-ink-2">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" checked={noFeed} onChange={(e) => setNoFeed(e.target.checked)} />
          <span>XML feed zatím nemám nebo nevím, kde ho najít – ozvěte se mi.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pa-count">Kolik máte přibližně nabídek? (nepovinné)</label>
            <input id="pa-count" inputMode="numeric" maxLength={6} className="input" placeholder={kind === 'AUTO' ? 'Např. 40' : 'Např. 120'} value={f.listingCount} onChange={set('listingCount')} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pa-note">Poznámka (nepovinné)</label>
          <textarea id="pa-note" rows={3} maxLength={2000} className="input h-auto py-2.5" placeholder="Např. jaký program používáte nebo kdy se vám můžeme ozvat." value={f.note} onChange={set('note')} />
        </div>
      </fieldset>

      {/* Past na roboty – člověk pole nevidí ani nevyplní */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="pa-fax">Fax</label><input id="pa-fax" name="fax" tabIndex={-1} autoComplete="off" />
      </div>

      <label className="flex items-start gap-3 border-t border-line pt-5 text-sm text-ink-2">
        <input type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>Souhlasím se zveřejněním nabídek firmy na DEJINZERAT.cz podle <Link href="/stranka/podminky" className="underline" target="_blank">podmínek používání</Link> a <Link href="/stranka/pravidla-inzerovani" className="underline" target="_blank">pravidel inzerování</Link>. Potvrzuji, že nabídky smím zveřejnit a že jsou pravdivé.</span>
      </label>
      {captchaSiteKey && (
        <>
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
          <div className="cf-turnstile" data-sitekey={captchaSiteKey} data-language="cs" />
        </>
      )}
      {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted">Údaje zpracujeme podle <Link href="/stranka/ochrana-udaju" className="underline">zásad ochrany osobních údajů</Link>, jen kvůli spolupráci.</p>
        <button className="btn btn-primary shrink-0" disabled={busy}>{busy ? 'Odesílám…' : 'Odeslat přihlášku'}</button>
      </div>
    </form>
  );
}
