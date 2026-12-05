/**
 * The default "Flash Lite" model: the user-facing `low` research tier AND the
 * background tiers (extraction, cron, summary, recommendation, scoring, comment
 * moderation). ONE literal — everything that needs this default reads it from
 * here, so the next model change is a one-line edit.
 */
export const GEMINI_FLASH_LITE_MODEL = 'gemini-3.5-flash-lite';

export default () => {
  return {
    env: process.env.APP_ENV || 'local',
    port: parseInt(process.env.APP_PORT || '3000', 10),
    frontendUrl: process.env.FRONTEND_URL,
    database: {
      url: process.env.DATABASE_URL,
      host: process.env.DB_HOST,
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USERNAME ?? process.env.POSTGRES_USER ?? 'admin',
      password: (
        process.env.DB_PASSWORD ??
        process.env.POSTGRES_PASSWORD ??
        ''
      ).toString(),
      database: process.env.DB_DATABASE,
      // NOTE: `synchronize` is intentionally NOT configured here. Schema changes
      // go through migrations only; the root TypeOrmModule in app.module.ts is the
      // single place that decides synchronize (opt-in via DB_SYNCHRONIZE, always
      // forced off in production).
    },
    finnhub: {
      apiKey: process.env.FINNHUB_API_KEY,
      baseUrl: process.env.FINNHUB_BASE_URL || 'https://finnhub.io/api/v1',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY,
      baseUrl: process.env.OPENAI_BASE_URL,
      // Per-request guardrails consumed by OpenAiProvider's SDK client: bound
      // retry budget and single-attempt timeout so a hung upstream can't stall
      // the research pipeline. Provider falls back to 2 / 60000 if unset.
      maxRetries: parseInt(process.env.OPENAI_MAX_RETRIES || '2', 10),
      timeoutMs: parseInt(process.env.OPENAI_TIMEOUT_MS || '60000', 10),
      models: {
        low: process.env.OPENAI_MODEL_LOW || 'gpt-4.1-mini', // Default to mini for extraction
        medium: process.env.OPENAI_MODEL_MEDIUM || 'gpt-4.1-mini',
        high: process.env.OPENAI_MODEL_HIGH || 'gpt-4o',
        deep: process.env.OPENAI_MODEL_DEEP || 'gpt-5.1',
      },
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackUrl: process.env.GOOGLE_CALLBACK_URL,
    },
    gemini: {
      apiKey: process.env.GEMINI_API_KEY,
      secondaryApiKey: process.env.GEMINI_API_KEY_SECONDARY,
      models: {
        // 'low' = the cheap/fast research tier the user picks in the research
        // dialog ("Flash Lite" card). gemini-3.5-flash-lite is stable (no
        // "-preview" suffix) and has a free tier, so it stays on the free key.
        // On a 429 it falls back to the other free models; the legacy 2.5
        // models are no longer in the fallback chain. The high-volume
        // background tiers (extraction/cron/summary/recommendation/scoring)
        // now run on the SAME model — so they also share its free quota at
        // Google with interactive "Flash Lite" research.
        low: process.env.GEMINI_MODEL_LOW || GEMINI_FLASH_LITE_MODEL,
        // 'medium' = the balanced "flash" tier. gemini-3.8-flash has no
        // '-preview' suffix, so it runs on the primary (free) key.
        medium: process.env.GEMINI_MODEL_MEDIUM || 'gemini-3.8-flash',
        // 'deep' = the premium tier: Gemini 4 Neon (replaces Gemini 4 Argon).
        // It has no free tier, so the provider routes it to the billed
        // (secondary) key — unless the user brought their own key.
        deep: process.env.GEMINI_MODEL_DEEP || 'gemini-4-neon',
        extraction:
          process.env.GEMINI_MODEL_EXTRACTION || GEMINI_FLASH_LITE_MODEL,
        // Local text tasks (summarize / score / recommend over text already in
        // the prompt — no web search; comment moderation uses the `scoring`
        // tier too). Flash Lite, and not env-tunable, on purpose: on the paid
        // (Tier 2) key Gemma has the lowest TPM of any model (16K) and a small
        // context, so big notes 429'd it; flash-lite gives 10M TPM, a 1M
        // context, and is cheap. Change GEMINI_FLASH_LITE_MODEL above (or the
        // entries below, to split a tier off) to move them.
        summary: GEMINI_FLASH_LITE_MODEL,
        recommendation: GEMINI_FLASH_LITE_MODEL,
        scoring: GEMINI_FLASH_LITE_MODEL,
      },
    },
    anthropic: {
      // Claude: the background worker models (Haiku, Sonnet) and the Opus /
      // Sonnet research options. Unset = Claude is off and the worker tiers
      // stay on Gemini (see LlmService).
      apiKey: process.env.ANTHROPIC_API_KEY,
      maxRetries: parseInt(process.env.ANTHROPIC_MAX_RETRIES || '2', 10),
      models: {
        deep: process.env.ANTHROPIC_MODEL_DEEP || 'claude-opus-5-5',
        high: process.env.ANTHROPIC_MODEL_DEEP || 'claude-opus-5-5',
        medium: process.env.ANTHROPIC_MODEL_MEDIUM || 'claude-sonnet-5-5',
        low: process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
        extraction: process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
        cron: process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
        summary: process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
        recommendation:
          process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
        scoring: process.env.ANTHROPIC_MODEL_WORKER || 'claude-haiku-5-5',
      },
    },
    llm: {
      // Provider for background work (extraction, scoring, summaries,
      // recommendations, scans). 'anthropic' = Claude Haiku / Sonnet; falls
      // back to Gemini when ANTHROPIC_API_KEY is not set.
      workerProvider: process.env.LLM_WORKER_PROVIDER || 'anthropic',
      // Hard daily cap on free-tier (primary-key) flash-lite calls. Kept below
      // Google's 500/day free quota so background/cron research stops on its
      // own and never escalates to the billed secondary key. DB-backed counter
      // (llm_daily_usage) survives Cloud Run instance restarts.
      dailyFreeLimit: parseInt(process.env.LLM_DAILY_FREE_LIMIT || '450', 10),
    },
    userSecrets: {
      // Keys for encrypting per-user secrets at rest (a user's personal Gemini
      // API key): "k2:<base64 32 bytes>,k1:<base64 32 bytes>" — first = active,
      // the rest decrypt only. Unset = stored unencrypted, as before. Parsed
      // and validated by SecretBox when the application starts.
      keys: process.env.USER_SECRETS_KEYS,
    },
    tickers: {
      // New tickers one non-admin user may make the platform start tracking
      // per 24 hours (each one costs provider calls + a research run). Admins
      // are exempt; tickers already tracked are never affected. 0 = non-admins
      // can only use the ticker-request flow.
      createDailyLimit: parseInt(
        process.env.TICKER_CREATE_DAILY_LIMIT || '10',
        10,
      ),
    },
    riskReward: {
      enabled: process.env.RRSCORE_ENABLED !== 'false',
      cron: process.env.RRSCORE_CRON_EXPRESSION || '0 * * * *',
      // Re-research cadence for the universe scan: a ticker is "due" once its
      // latest analysis is older than this (or it has never been analysed).
      // Defaults to 7 days ("raz za tyzden").
      maxAgeHours: parseInt(process.env.RRSCORE_MAX_AGE_HOURS || '168', 10),
      batchSize: parseInt(process.env.RRSCORE_BATCH_SIZE || '50', 10),
      provider: process.env.RRSCORE_PROVIDER || 'anthropic',
    },
    marketData: {
      stalePriceMinutes: parseInt(
        process.env.MARKET_DATA_STALE_PRICE_MINUTES || '15',
        10,
      ),
      staleFundamentalsHours: parseInt(
        process.env.MARKET_DATA_STALE_FUNDAMENTALS_HOURS || '24',
        10,
      ),
    },
    http: {
      readTimeout: parseInt(process.env.HTTP_READ_TIMEOUT_SEC || '10', 10),
      writeTimeout: parseInt(process.env.HTTP_WRITE_TIMEOUT_SEC || '10', 10),
    },
    firebase: {
      serviceAccountJson:
        process.env.GCP_SA_KEY || process.env.FIREBASE_CREDENTIALS_JSON,
      projectId: process.env.FIREBASE_PROJECT_ID,
    },
  };
};
