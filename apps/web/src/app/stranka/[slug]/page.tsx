import type { Metadata } from 'next';
import { cache } from 'react';
import { cutWords, DESC_FILLERS, fitDescription } from '@dej/shared';
import { Markdown, plainText } from '@/components/markdown';
import { OpenSupportButton } from '@/components/support/open-support-button';
import { api, ApiError } from '@/lib/api';
import { fillTokens, getOperator } from '@/lib/operator';
import { redirectOrNotFound } from '@/lib/redirects';
import { social } from '@/lib/seo';
import { BackButton } from '@/components/back-button';

type P = { slug: string; title: string; content: string; updatedAt: string; description?: string | null; effectiveFrom?: string | null; reviewedAt?: string | null };
type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  let p: P;
  try { p = await api<P>(`/pages/${encodeURIComponent(slug)}`, { revalidate: 300, auth: false }); } catch (e) {
    if (e instanceof ApiError && e.status === 404) return redirectOrNotFound(`/stranka/${slug}`);
    throw e;
  }
  return { ...p, content: fillTokens(p.content, await getOperator()) };
});

const date = (d: string) => new Date(d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' });
const DRAFT_RE = /^>\s?\*\*Návrh[^\n]*\n?/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  // Popis 110–160 znaků (docs/SEO-DELKY.md): krátký doplníme začátkem textu stránky, dlouhý zkrátíme po slovech
  const body = plainText(p.content.replace(DRAFT_RE, ''));
  const own = p.description?.trim() ?? '';
  const start = own && own.length < 110 ? `${own} ${cutWords(body, 158 - own.length)}` : own || body;
  const description = fitDescription(start, ['Informace pro uživatele portálu DEJINZERAT.cz.', ...DESC_FILLERS]);
  const path = `/stranka/${p.slug}`;
  return { title: p.title, description, alternates: { canonical: path }, ...social({ title: p.title, description, path }) };
}

/** Na stránkách Kontakt a Nápověda je hned nahoře tlačítko do okna Podpora (docs/PODPORA.md). */
const SUPPORT_PAGES = new Set(['kontakt', 'napoveda']);
function SupportBox() {
  return (
    <div className="card mt-6 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
      <p className="text-[16px]">Nejrychleji poradíme v okně Podpora – časté dotazy vyřešíte hned, jinak vám odpoví člověk.</p>
      <OpenSupportButton />
    </div>
  );
}

export default async function Page({ params }: Props) {
  const p = await load((await params).slug);
  return (
    <article className="container-x max-w-3xl py-6 sm:py-10">
      <BackButton fallback="/" className="mb-2" />
      <h1 className="h-display text-3xl font-bold sm:text-4xl">{p.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {p.effectiveFrom ? <>Účinné od {date(p.effectiveFrom)} · </> : null}
        Aktualizováno {date(p.updatedAt)}
        {p.reviewedAt ? <> · Zkontrolováno právníkem {date(p.reviewedAt)}</> : null}
      </p>
      {SUPPORT_PAGES.has(p.slug) && <SupportBox />}
      <div className="mt-8"><Markdown source={p.content} /></div>
    </article>
  );
}
