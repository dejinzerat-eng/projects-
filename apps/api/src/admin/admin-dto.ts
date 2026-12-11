import { z } from 'zod';

/**
 * Důvod u zásahů administrace je NEPOVINNÝ (přání objednatele 2026-11-29): topování, zvýraznění,
 * úpravy, zamítnutí, blokace… se provedou i bez vyplnění. Prázdný text = žádný důvod (undefined).
 * Akce se do auditního logu zapisuje vždy, jen s `reason: null`.
 */
export const optionalReason = z.string().trim().max(500, 'Důvod může mít nejvýše 500 znaků.').optional().transform((v) => v || undefined);

/** Text, který dostane autor / uživatel, když administrátor důvod nevyplní. */
export const DEFAULT_REASON = {
  reject: 'Inzerát nesplňuje pravidla portálu.',
  delete: 'Inzerát byl odstraněn, protože nesplňuje pravidla portálu.',
  restrict: 'Omezeno administrátorem.',
} as const;

export const ModerateDto = z.object({ action: z.enum(['approve', 'reject', 'delete']), reason: optionalReason });

/** Důvod uložený k inzerátu a poslaný autorovi (u schválení žádný). */
export function moderationReason(action: 'approve' | 'reject' | 'delete', reason?: string): string | null {
  return action === 'approve' ? null : (reason ?? DEFAULT_REASON[action]);
}

/** Nejvíc inzerátů v jedné hromadné akci (Administrace › Inzeráty › zaškrtnuté). */
export const BULK_MAX = 100;

/**
 * Hromadná akce nad zaškrtnutými inzeráty (přání objednatele 2026-12-05): schválit / zamítnout / smazat / smazat natrvalo.
 * Jeden důvod pro všechny; každý inzerát se zpracuje stejně jako jednotlivé tlačítko (upozornění autorovi, audit).
 */
export const BulkModerateDto = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1, 'Vyberte aspoň jeden inzerát.').max(BULK_MAX, `Najednou lze zpracovat nejvýše ${BULK_MAX} inzerátů.`)
    .transform((ids) => [...new Set(ids)]),
  action: z.enum(['approve', 'reject', 'delete', 'purge']),
  reason: optionalReason,
});

/** Trvalé smazání – poznámka jen do auditního logu (autor už dostal upozornění při smazání / zamítnutí). */
export const PurgeDto = z.object({ reason: optionalReason }).optional();

export const StaffEditDto = z.object({
  title: z.string().trim().min(5, 'Název musí mít alespoň 5 znaků.').max(90).optional(),
  description: z.string().trim().min(20, 'Popis musí mít alespoň 20 znaků.').max(8000).optional(),
  price: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  status: z.enum(['ACTIVE', 'RESERVED', 'SOLD', 'EXPIRED']).optional(),
  reason: optionalReason,
});

/**
 * Změna kategorie cizího inzerátu (docs/ZMENA-KATEGORIE.md). `categoryId` = cílová podkategorie.
 * `dryRun`: nic neuloží, jen vrátí, které parametry se nepřenesou (dialog je ukáže před potvrzením).
 * `notify` (výchozí ano): autor dostane upozornění v účtu.
 */
export const ChangeCategoryDto = z.object({
  categoryId: z.string().trim().min(1, 'Vyberte kategorii.').max(40),
  dryRun: z.boolean().optional(),
  notify: z.boolean().default(true),
  reason: optionalReason,
});

export const PromoteDto = z.object({ topDays: z.number().int().min(0).max(90).optional(), highlightDays: z.number().int().min(0).max(90).optional(), bump: z.boolean().optional(), reason: optionalReason });

export const StatusDto = z.object({ status: z.enum(['ACTIVE', 'BLOCKED', 'RESTRICTED']), reason: optionalReason });
