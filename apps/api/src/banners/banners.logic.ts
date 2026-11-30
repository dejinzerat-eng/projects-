import { z } from 'zod';

/** Nejvíc aktivních bannerů, které API pošle na úvodní stránku (střídají se ve 3 místech – BANNER_SLOTS v @dej/shared). */
export const PUBLIC_BANNERS = 30;
/** Největší soubor obrázku banneru (limit požadavku na Vercelu je 4,5 MB). */
export const MAX_BANNER_BYTES = 4 * 1024 * 1024;
/** Nejvíc variant (obrázků) jednoho banneru. */
export const MAX_BANNER_IMAGES = 10;
/** Volby střídání variant v sekundách (0 = jen náhodná varianta při načtení stránky). Výchozí 6 s. */
export const ROTATE_CHOICES = [0, 4, 6, 8, 10, 15, 30] as const;
export const DEFAULT_ROTATE_SECONDS = 6;

export interface BannerVariant { id: string | null; imageUrl: string }

/**
 * Varianty banneru v pořadí. Banner bez řádků BannerImage (vytvořený starší verzí webu) má
 * jedinou variantu – svůj `imageUrl`.
 */
export function variantsOf(b: { imageUrl: string; images?: { id: string; imageUrl: string }[] }): BannerVariant[] {
  return b.images?.length ? b.images.map((i) => ({ id: i.id, imageUrl: i.imageUrl })) : [{ id: null, imageUrl: b.imageUrl }];
}

/** Prohození s vedlejší položkou; vrátí nové pořadí id (nebo null, když posun nejde). */
export function moveInList(ids: string[], id: string, direction: 'up' | 'down'): string[] | null {
  const i = ids.indexOf(id);
  if (i < 0) return null;
  const j = direction === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Odkaz banneru: celá adresa https:// (http://) nebo cesta na našem webu začínající „/“. Prázdný = bez odkazu. */
export function validBannerLink(v: string): boolean {
  if (/^\/(?!\/)[^\s]*$/.test(v)) return true;
  try {
    const u = new URL(v);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname && !u.username && !u.password && !/\s/.test(v);
  } catch { return false; }
}

/** Přepínač z formuláře (multipart posílá text) i z JSONu. */
const flag = z.union([z.boolean(), z.enum(['true', 'false', '1', '0', 'on'])]).transform((v) => v === true || v === 'true' || v === '1' || v === 'on');

/** Pole formuláře banneru (multipart i JSON). */
export const BannerFields = z.object({
  alt: z.string().trim().min(2, 'Vyplňte krátký popis banneru (pro nevidomé a vyhledávače).').max(160, 'Popis může mít nejvýše 160 znaků.'),
  linkUrl: z.string().trim().max(500, 'Odkaz je příliš dlouhý.').transform((v) => v || null)
    .refine((v) => v === null || validBannerLink(v), 'Odkaz musí začínat https:// (nebo / pro stránku na našem webu).').optional(),
  active: flag.optional(),
  rotateSeconds: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().int()
    .refine((v) => (ROTATE_CHOICES as readonly number[]).includes(v), `Střídání vyberte z nabídky (${ROTATE_CHOICES.join(', ')} s).`).optional()),
});
