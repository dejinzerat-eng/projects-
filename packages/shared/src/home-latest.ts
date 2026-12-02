/**
 * Nejnovější inzeráty na úvodní stránce ze všech kategorií (přání Kose 2. 12. 2026): stejný počet jako dřív,
 * ale střídavě z každé hlavní kategorie – nejdřív nejnovější inzerát z každé kategorie, pak druhý nejnovější atd.
 * V každém kole jdou kategorie podle toho, jak čerstvý je jejich inzerát. Čistá logika – test home-latest.spec.ts.
 */
export function mixByCategory<T extends { createdAt: number }>(groups: T[][], n: number): T[] {
  const out: T[] = [];
  const seen = new Set<unknown>();
  for (let round = 0; out.length < n; round++) {
    const row = groups.map((g) => g[round]).filter((x): x is T => !!x);
    if (!row.length) break;
    for (const x of row.sort((a, b) => b.createdAt - a.createdAt)) {
      const id = (x as { id?: unknown }).id ?? x;
      if (seen.has(id)) continue;
      seen.add(id); out.push(x);
      if (out.length >= n) break;
    }
  }
  return out;
}
