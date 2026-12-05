export type LlmProviderName = 'openai' | 'gemini' | 'anthropic' | 'ensemble';

export type QualityTier =
  | 'low'
  | 'medium'
  | 'high'
  | 'deep'
  | 'extraction'
  | 'cron'
  | 'summary'
  | 'recommendation'
  | 'scoring';

export interface ResearchPrompt {
  question: string;
  tickers: string[];
  numericContext: unknown;
  style?: string;
  maxTokens?: number;
  quality?: QualityTier;
  provider?: LlmProviderName;
  apiKey?: string;
  /**
   * Background work nobody paid for (implied for `quality: 'cron'`).
   * Gemini: the call stays on the free primary key and NEVER escalates to the
   * billed secondary key. Claude (no free tier): allowed only on the cheap
   * worker models (Haiku / Sonnet, never Opus) and counted against the daily
   * background cap (LLM_DAILY_FREE_LIMIT).
   */
  freeOnly?: boolean;
}

export interface ResearchResult {
  provider: LlmProviderName;
  models: string[];
  answerMarkdown: string;
  citations?: string[];
  tokensIn?: number;
  tokensOut?: number;
  groundingMetadata?: any;
  thoughts?: string;
}

export interface ILlmProvider {
  generate(prompt: ResearchPrompt): Promise<ResearchResult>;
}
