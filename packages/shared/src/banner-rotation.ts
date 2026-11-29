/**
 * Střídání reklamních bannerů na úvodní stránce (čistá logika bez Reactu – testy v API).
 *
 * Na stránce jsou 3 místa vedle sebe. Každé místo ukazuje jeden banner; má-li banner víc variant
 * (obrázků), místo je postupně projde. Je-li aktivních bannerů víc než míst, čekají ve frontě:
 * když místo svůj banner „dokončí“ (ukázalo všechny jeho varianty), předá ho na konec fronty
 * a vezme si první čekající. Žádný banner tak není vidět ve dvou místech zároveň a všechny se
 * dostanou na řadu stejně často.
 */

/** Kolik míst pro bannery je na úvodní stránce vedle sebe. */
export const BANNER_SLOTS = 3;
/** Po kolika sekundách se mění banner, který své varianty nestřídá (rotateSeconds = 0 nebo jediná varianta). */
export const DEFAULT_BANNER_SECONDS = 6;

export interface RotationBanner { variants: number; rotateSeconds: number }
export interface RotationSlot { banner: number; variant: number; seen: number }
export interface RotationState { slots: RotationSlot[]; queue: number[] }

const rotatesVariants = (b: RotationBanner) => b.variants > 1 && b.rotateSeconds > 0;

/**
 * Výchozí stav: pořadí bannerů posunuté o `offset` (náhodný začátek pro každého návštěvníka),
 * prvních `slots` bannerů jde do míst, ostatní čekají ve frontě. `pick` vybere první variantu banneru.
 */
export function startRotation(banners: RotationBanner[], offset = 0, pick: (banner: number) => number = () => 0, slots = BANNER_SLOTS): RotationState {
  const n = banners.length;
  const order = Array.from({ length: n }, (_, i) => (((i + offset) % n) + n) % n);
  return {
    slots: order.slice(0, slots).map((banner) => ({ banner, variant: Math.min(Math.max(0, pick(banner)), Math.max(0, banners[banner].variants - 1)), seen: 1 })),
    queue: order.slice(slots),
  };
}

/** Má smysl něco střídat? (čekající banner ve frontě, nebo banner se střídáním variant) */
export function canRotate(state: RotationState, banners: RotationBanner[]): boolean {
  return state.queue.length > 0 || state.slots.some((s) => rotatesVariants(banners[s.banner]));
}

/** Za kolik sekund se místo změní (podle banneru, který v něm právě je). */
export function slotDelay(state: RotationState, slot: number, banners: RotationBanner[]): number {
  const b = banners[state.slots[slot].banner];
  return b.rotateSeconds > 0 ? b.rotateSeconds : DEFAULT_BANNER_SECONDS;
}

/**
 * Další krok jednoho místa: další varianta téhož banneru, a když už ukázalo všechny, výměna
 * za první banner z fronty. Bez fronty se varianty střídají dokola. Vrací stejný objekt, když se nic nemění.
 */
export function stepRotation(state: RotationState, slot: number, banners: RotationBanner[], pick: (banner: number) => number = () => 0): RotationState {
  const s = state.slots[slot];
  if (!s) return state;
  const b = banners[s.banner];
  const nextVariant = (seen: number): RotationState => ({
    ...state, slots: state.slots.map((x, i) => (i === slot ? { ...s, variant: (s.variant + 1) % b.variants, seen } : x)),
  });
  if (rotatesVariants(b) && s.seen < b.variants) return nextVariant(s.seen + 1);
  if (state.queue.length) {
    const [next, ...rest] = state.queue;
    const variant = Math.min(Math.max(0, pick(next)), Math.max(0, banners[next].variants - 1));
    return { slots: state.slots.map((x, i) => (i === slot ? { banner: next, variant, seen: 1 } : x)), queue: [...rest, s.banner] };
  }
  if (rotatesVariants(b)) return nextVariant(s.seen);
  return state;
}
