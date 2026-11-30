/**
 * Krok sestavení na Vercelu: migrace a seed jen tam, kam patří (viz src/deploy/db-guard.ts
 * a docs/ODDELENE-DATABAZE.md). Spouští se z `pnpm --filter @dej/api vercel-build`.
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { spawnSync } from 'child_process';
import { DB_MARKER_KEY, DbMarker, DbState, parseMarker, planDbStep } from './deploy/db-guard';

function dbHost(): string {
  try { return new URL(process.env.DATABASE_URL ?? '').hostname || '(neznámý)'; } catch { return '(neplatná adresa)'; }
}

async function readState(prisma: PrismaClient): Promise<DbState> {
  const [t] = await prisma.$queryRawUnsafe<{ migrations: string | null; setting: string | null }[]>(
    `SELECT to_regclass('"_prisma_migrations"')::text AS migrations, to_regclass('"Setting"')::text AS setting`,
  );
  let marker: DbMarker | null = null;
  if (t?.setting) {
    const row = await prisma.setting.findUnique({ where: { key: DB_MARKER_KEY } });
    marker = parseMarker(row?.value);
  }
  return { marker, migrated: !!t?.migrations };
}

function run(cmd: string, args: string[]) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: process.env });
  if (r.status !== 0) throw new Error(`Příkaz selhal: ${cmd} ${args.join(' ')}`);
}

async function main() {
  const env = process.env.VERCEL_ENV;
  const prisma = new PrismaClient();
  try {
    const state = await readState(prisma);
    const plan = planDbStep(env, state);
    console.log(`[databáze] prostředí=${env ?? 'mimo Vercel'} server=${dbHost()} značka=${state.marker ?? 'žádná'} migrace=${state.migrated ? 'ano' : 'ne'}`);
    if (plan.fail) { console.error(`\n[databáze] CHYBA: ${plan.fail}\n`); process.exit(1); }
    if (plan.warn) console.warn(`\n[databáze] POZOR: ${plan.warn}\n`);
    if (plan.migrate) run(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy']);
    if (plan.seed) run(process.execPath, ['dist/seed.js']);
    if (plan.mark) {
      await prisma.setting.upsert({
        where: { key: DB_MARKER_KEY },
        create: { key: DB_MARKER_KEY, value: plan.mark as Prisma.InputJsonValue },
        update: { value: plan.mark as Prisma.InputJsonValue },
      });
      console.log(`[databáze] označeno: ${plan.mark}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
