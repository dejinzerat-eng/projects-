export const config = {
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000'),
  publicApiUrl: process.env.PUBLIC_API_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:4000'),
  /**
   * Další vlastní adresy webu, ze kterých se smí ukládat (čárkami oddělené). Výchozí: stará adresa
   * dejinzerat.vercel.app, která pořád zobrazuje stejný web. Podobu s/bez www hlavní adresy není třeba uvádět.
   */
  extraOrigins: process.env.EXTRA_ORIGINS ?? 'https://dejinzerat.vercel.app',
  redisUrl: process.env.REDIS_URL,
  meiliUrl: process.env.MEILI_URL ?? (process.env.VERCEL ? '' : 'http://127.0.0.1:7700'),
  meiliKey: process.env.MEILI_KEY ?? '',
  /** Cookie jen přes HTTPS: výchozí na Vercelu, jinak COOKIE_SECURE=1 (COOKIE_SECURE=0 vypne). */
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === '1' : !!process.env.VERCEL,
  /** Verze podmínek používání, se kterou uživatel souhlasí při registraci (ukládá se k účtu). */
  termsVersion: process.env.TERMS_VERSION ?? '2026-11-25',
  /** Inzeráty čekají na schválení moderátorem (jinak se zveřejní hned a kontroluje je automat). */
  premoderation: process.env.PREMODERATION === '1',
  listingDays: Number(process.env.LISTING_DAYS ?? 30),
  google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET },
  apple: {
    clientId: process.env.APPLE_CLIENT_ID, teamId: process.env.APPLE_TEAM_ID, keyId: process.env.APPLE_KEY_ID,
    privateKey: process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  },
  gosms: {
    clientId: process.env.GOSMS_CLIENT_ID?.trim(), clientSecret: process.env.GOSMS_CLIENT_SECRET?.trim(),
    channel: process.env.GOSMS_CHANNEL ? Number(process.env.GOSMS_CHANNEL) : undefined,
    apiBase: process.env.GOSMS_API_URL ?? 'https://app.gosms.cz',
  },
  turnstileSecret: process.env.TURNSTILE_SECRET?.trim() || undefined,
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY?.trim() || undefined,
  resendKey: process.env.RESEND_API_KEY,
  /** Adresa API Resend (v testech falešný server). */
  resendUrl: (process.env.RESEND_API_URL ?? 'https://api.resend.com').replace(/\/$/, ''),
  /** Kam poslat upozornění na novou přihlášku autobazaru / RK (čárkami oddělené). Výchozí: e-mail provozovatele (OPERATOR_EMAIL). */
  partnerNotifyEmail: process.env.PARTNER_NOTIFY_EMAIL?.trim() || undefined,
  /** Kam poslat upozornění na nový dotaz na podporu (čárkami oddělené). Výchozí: e-mail provozovatele (OPERATOR_EMAIL). docs/PODPORA.md */
  supportNotifyEmail: process.env.SUPPORT_NOTIFY_EMAIL?.trim() || undefined,
  mailFrom: process.env.MAIL_FROM ?? 'DEJINZERAT.cz <noreply@dejinzerat.cz>',
  /** Reply-To všech e-mailů: skutečná schránka, kam odpověď dojde (noreply@ bez Reply-To spamové filtry hodnotí hůř). Výchozí: OPERATOR_EMAIL. */
  mailReplyTo: process.env.MAIL_REPLY_TO?.trim() || process.env.OPERATOR_EMAIL?.trim() || undefined,
  /** Pauza mezi e-maily při hromadném rozesílání (ms) – Resend povoluje jen několik požadavků za sekundu. */
  mailIntervalMs: Number(process.env.MAIL_INTERVAL_MS ?? 600),
  s3: {
    endpoint: process.env.S3_ENDPOINT || undefined,
    region: process.env.S3_REGION || 'auto',
    bucket: process.env.S3_BUCKET || '',
    accessKeyId: process.env.S3_ACCESS_KEY || '',
    secretAccessKey: process.env.S3_SECRET_KEY || '',
    publicUrl: process.env.S3_PUBLIC_URL || '',
  },
};
