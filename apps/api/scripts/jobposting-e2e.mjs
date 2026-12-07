// Test strukturovaných dat pracovních nabídek (docs/PRACOVNI-NABIDKY-GOOGLE.md).
// Spuštění: pnpm --filter @dej/api jobposting:e2e
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../../web/src/lib/jsonld.ts', import.meta.url));
const out = await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const base = {
  id: 'x1', number: 10170, slug: 'autoelektrikar', title: 'Autoelektrikář', description: 'Popis práce', price: null, currency: 'CZK', condition: null, offerType: 'SELL', status: 'ACTIVE',
  city: 'Jihočeský kraj', region: 'JHC', zip: null, attributes: {}, publishedAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z', expiresAt: '2027-01-01T10:00:00Z', images: [],
  category: { slug: 'nabidka-prace', name: 'Nabídka práce', parent: { slug: 'prace-a-brigady', name: 'Práce a brigády' } },
  seller: { id: 'u1', name: 'budweis', isBusiness: false, companyName: null, rating: null, reviewCount: 0 },
};
const types = (ld) => ld.map((x) => x['@type']);

// 1) Soukromá osoba: žádný JobPosting (Google nepřijme Person), jen drobečková navigace
let ld = mod.listingJsonLd(base);
assert.deepEqual(types(ld), ['BreadcrumbList']);

// 2) Firma bez názvu firmy: také bez JobPosting (nevymýšlíme jméno zaměstnavatele)
ld = mod.listingJsonLd({ ...base, seller: { ...base.seller, isBusiness: true } });
assert.deepEqual(types(ld), ['BreadcrumbList']);

// 3) Firma s názvem: platný JobPosting
ld = mod.listingJsonLd({ ...base, city: 'České Budějovice', zip: '37001', price: 32000, attributes: { jobType: ['Plný úvazek', 'Home office'] },
  seller: { ...base.seller, isBusiness: true, companyName: 'Auto Servis s.r.o.' } });
assert.deepEqual(types(ld), ['JobPosting', 'BreadcrumbList']);
const j = ld[0];
assert.deepEqual(j.hiringOrganization['@type'], 'Organization');
assert.equal(j.hiringOrganization.name, 'Auto Servis s.r.o.');
assert.deepEqual(j.jobLocation.address, { '@type': 'PostalAddress', addressLocality: 'České Budějovice', addressRegion: 'Jihočeský kraj', postalCode: '37001', addressCountry: 'CZ' });
assert.deepEqual(j.employmentType, ['FULL_TIME']);
assert.equal(j.baseSalary.value.value, 32000);
assert.equal(j.baseSalary.value.unitText, 'MONTH');
for (const k of ['title', 'description', 'datePosted', 'validThrough']) assert.ok(j[k], `chybí ${k}`);

// 4) V obci je jen kraj (staré inzeráty): bez addressLocality, jen kraj; bez úvazku a mzdy pole chybí (nevymýšlíme)
ld = mod.listingJsonLd({ ...base, seller: { ...base.seller, isBusiness: true, companyName: 'Firma a.s.' } });
assert.deepEqual(ld[0].jobLocation.address, { '@type': 'PostalAddress', addressRegion: 'Jihočeský kraj', addressCountry: 'CZ' });
assert.equal(ld[0].employmentType, undefined);
assert.equal(ld[0].baseSalary, undefined);

// 5) Slovensko: země SK podle kraje
assert.equal(mod.jobAddress({ city: 'Bratislava', region: 'BA', zip: null }).addressCountry, 'SK');

// 6) Hledám práci a ostatní kategorie se nemění
ld = mod.listingJsonLd({ ...base, category: { ...base.category, slug: 'hledam-praci' } });
assert.deepEqual(types(ld), ['Service', 'BreadcrumbList']);

console.log('OK – strukturovaná data pracovních nabídek odpovídají pravidlům Google (6 kontrol).');

// --- Podmínky vrácení (docs/GOOGLE-VRACENI-ZBOZI.md) ---
const prod = { ...base, title: 'Pračka', price: 5000, category: { slug: 'pracky', name: 'Pračky', parent: { slug: 'domacnost', name: 'Domácnost' } } };
// 7) Soukromý prodejce, zboží: vrácení není možné, země podle kraje
ld = mod.listingJsonLd(prod);
assert.equal(ld[0]['@type'], 'Product');
assert.deepEqual(ld[0].offers.hasMerchantReturnPolicy, { '@type': 'MerchantReturnPolicy', applicableCountry: 'CZ', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' });
assert.equal(mod.listingJsonLd({ ...prod, region: 'BA' })[0].offers.hasMerchantReturnPolicy.applicableCountry, 'SK');
// 8) Auto od soukromníka: také
ld = mod.listingJsonLd({ ...prod, category: { slug: 'osobni-automobily', name: 'Osobní automobily', parent: { slug: 'auto-moto', name: 'Auto-moto' } } });
assert.equal(ld[0]['@type'], 'Car');
assert.ok(ld[0].offers.hasMerchantReturnPolicy);
// 9) Firma: podmínky neznáme, nic nevymýšlíme
ld = mod.listingJsonLd({ ...prod, seller: { ...base.seller, isBusiness: true, companyName: 'Bazar s.r.o.' } });
assert.equal(ld[0].offers.hasMerchantReturnPolicy, undefined);
// 10) Reality a služby: nejsou obchodní nabídka zboží, beze změny
ld = mod.listingJsonLd({ ...prod, category: { slug: 'byty', name: 'Byty', parent: { slug: 'reality', name: 'Reality' } } });
assert.equal(ld[0].offers.hasMerchantReturnPolicy, undefined);
console.log('OK – podmínky vrácení odpovídají pravidlům Google (4 kontroly).');
