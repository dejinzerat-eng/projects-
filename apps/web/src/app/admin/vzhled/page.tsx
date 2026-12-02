import { SeasonEditor, type SeasonState } from '@/components/admin/season';
import { api } from '@/lib/api';
import { access, NoAccess } from '../_access';

/** Administrace › Vzhled webu – sváteční témata (docs/SVATECNI-VZHLED.md). */
export default async function Page() {
  if (!(await access('pages.edit')).ok) return <NoAccess />;
  const state = await api<SeasonState>('/admin/season');
  return (
    <div>
      <h1 className="h-display mb-2 text-3xl font-bold">Vzhled webu</h1>
      <p className="mb-5 max-w-3xl text-muted">
        Sváteční vzhled přidá k běžnému designu <strong className="text-ink-2">sváteční barvy tlačítek a odkazů</strong>, tenkou barevnou linku
        pod hlavičkou a na úvodní stránce sváteční pás s 3D ilustracemi, přáním a jemnou animací. Logo, písmo a velikosti textu zůstávají stejné.
        Tlačítkem <strong className="text-ink-2">Náhled na webu</strong> si téma prohlédnete na celém webu jen ve svém prohlížeči – návštěvníci nic nevidí.
      </p>
      <SeasonEditor initial={state} />
    </div>
  );
}
