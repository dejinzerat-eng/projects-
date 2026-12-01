import { BannersEditor, type AdminBanner } from '@/components/admin/banners';
import { api } from '@/lib/api';
import { access, NoAccess } from '../_access';

export default async function Page() {
  if (!(await access('banners.manage')).ok) return <NoAccess />;
  const [rows, feed] = await Promise.all([api<AdminBanner[]>('/admin/banners'), api<{ feedBannerEvery: number }>('/admin/banners/feed')]);
  return (
    <div>
      <h1 className="h-display mb-2 text-3xl font-bold">Reklamní bannery</h1>
      <p className="mb-5 max-w-3xl text-muted">
        Na úvodní stránce jsou 3 místa pro bannery vedle sebe (na mobilu pod sebou). Je-li aktivních bannerů víc než 3, v těchto místech se střídají v pořadí, které změníte šipkami.
        Doporučený rozměr obrázku je <strong className="text-ink-2">1200 × 600 px</strong> (poměr 2 : 1), formát JPG, PNG, WebP nebo GIF do 4 MB.
        Každý banner může mít <strong className="text-ink-2">až 10 variant</strong> (obrázků): návštěvník nejdřív uvidí náhodnou
        a pak se na webu plynule střídají (výchozí každých 6 sekund, při najetí myší se zastaví). Bez aktivního banneru se řada vůbec nezobrazí.
        Aktivní bannery se navíc ukazují i po jednom mezi inzeráty (nastavení hned níže).
      </p>
      <BannersEditor rows={rows} feedEvery={feed.feedBannerEvery} />
    </div>
  );
}
