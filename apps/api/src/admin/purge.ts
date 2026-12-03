/** Stavy, ze kterých jde inzerát smazat natrvalo (nejdřív ho musí moderátor smazat nebo zamítnout). */
export const PURGEABLE = ['DELETED', 'REJECTED'] as const;

/**
 * Smí se inzerát smazat natrvalo? Vrací důvod odmítnutí (text pro administrátora), nebo null = smí.
 * Otevřená námitka (čl. 20 DSA) brání smazání – po kladném vyřízení se inzerát musí dát obnovit.
 */
export function canPurge(status: string, openAppeals: number): string | null {
  if (!(PURGEABLE as readonly string[]).includes(status)) return 'Natrvalo jde smazat jen smazaný nebo zamítnutý inzerát. Nejdřív ho smažte tlačítkem „Smazat“.';
  if (openAppeals > 0) return 'Proti rozhodnutí běží námitka autora. Nejdřív ji vyřiďte v Administraci › Nezákonný obsah.';
  return null;
}
