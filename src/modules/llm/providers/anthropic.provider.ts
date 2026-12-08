import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import {
  ILlmProvider,
  QualityTier,
  ResearchPrompt,
  ResearchResult,
} from '../llm.types';
import { LlmBudgetService } from '../llm-budget.service';
import { LlmUnavailableException } from '../llm-unavailable.exception';

export const CLAUDE_OPUS_MODEL = 'claude-opus-5-5';
export const CLAUDE_SONNET_MODEL = 'claude-sonnet-5-5';
export const CLAUDE_HAIKU_MODEL = 'claude-haiku-5-5';

type Effort = 'low' | 'medium' | 'high';

/** Tiers that work only on text already in the prompt: no web search. */
const LOCAL_TEXT_TIERS = new Set<QualityTier>([
  'extraction',
  'summary',
  'recommendation',
  'scoring',
]);

/** A paused server-tool turn is resumed at most this many times. */
const MAX_RESUMES = 4;

/**
 * Claude, through the Anthropic API (key: ANTHROPIC_API_KEY).
 *
 * - Background work runs on the worker models: Haiku for the high-volume
 *   text tiers (extraction, cron, summary, recommendation, scoring, low) and
 *   Sonnet for the `medium` tier (grounded research the jobs run).
 * - Interactive research: `deep` / `high` = Opus, `medium` = Sonnet (the
 *   free-tier research option).
 * - Research tiers search the web with the server-side web search tool; the
 *   local text tiers never do.
 *
 * Every Claude call is billed: there is no free tier. A `freeOnly` call
 * (background work nobody paid for) is allowed only on the worker models and
 * is counted against the same daily cap (LLM_DAILY_FREE_LIMIT) that the
 * background jobs check before queueing work.
 *
 * `prompt.apiKey` is ignored: the key users can store is a Gemini key.
 */
@Injectable()
export class AnthropicProvider implements ILlmProvider {
  private readonly logger = new Logger(AnthropicProvider.name);
  private readonly client?: Anthropic;

  private readonly defaultModels: Record<QualityTier, string> = {
    deep: CLAUDE_OPUS_MODEL,
    high: CLAUDE_OPUS_MODEL,
    medium: CLAUDE_SONNET_MODEL,
    low: CLAUDE_HAIKU_MODEL,
    extraction: CLAUDE_HAIKU_MODEL,
    cron: CLAUDE_HAIKU_MODEL,
    summary: CLAUDE_HAIKU_MODEL,
    recommendation: CLAUDE_HAIKU_MODEL,
    scoring: CLAUDE_HAIKU_MODEL,
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly budgetService: LlmBudgetService,
  ) {
    const apiKey = this.configService.get<string>('anthropic.apiKey');
    if (apiKey) {
      this.client = new Anthropic({
        apiKey,
        maxRetries: this.configService.get<number>('anthropic.maxRetries') ?? 2,
      });
    }
  }

  /** Whether ANTHROPIC_API_KEY is set. */
  isConfigured(): boolean {
    return !!this.client;
  }

  resolveModel(quality?: QualityTier): string {
    const models = {
      ...this.defaultModels,
      ...(this.configService.get<Partial<Record<QualityTier, string>>>(
        'anthropic.models',
      ) || {}),
    };
    return models[quality ?? 'medium'] ?? models.medium;
  }

  async generate(prompt: ResearchPrompt): Promise<ResearchResult> {
    if (!this.client) throw new LlmUnavailableException('not_configured');

    const quality: QualityTier = prompt.quality ?? 'medium';
    const model = this.resolveModel(quality);
    const isOpus = model.startsWith('claude-opus');
    const isHaiku = model.startsWith('claude-haiku');
    const freeOnly = prompt.freeOnly === true || quality === 'cron';

    // Background work nobody paid for never runs on Opus.
    if (freeOnly && isOpus) {
      throw new Error(`A free-only call cannot use ${model}`);
    }

    const isExtraction = quality === 'extraction';
    const isLocalText = LOCAL_TEXT_TIERS.has(quality);
    const context = JSON.stringify(prompt.numericContext ?? {});
    const system = isExtraction
      ? 'You are a strict data extraction engine. Read the provided text and output ONLY the requested JSON. Do not invent fields. Use null for anything not explicitly stated in the text.'
      : isLocalText
        ? `You are a concise financial analyst. Answer using only the provided context and do not invent facts.\nContext: ${context}`
        : `You are a financial analyst performing deep research. Use the web search tool to find the latest news, earnings reports, filings, press releases, fundamentals and market sentiment for the requested tickers; do not rely only on what you already know.\nContext: ${context}`;

    const effort: Effort = isOpus ? 'high' : isHaiku ? 'low' : 'medium';
    const tools: Anthropic.Beta.BetaToolUnion[] = isLocalText
      ? []
      : [
          {
            type: 'web_search_20260318',
            name: 'web_search',
            max_uses: isOpus ? 10 : 5,
          },
        ];

    const messages: Anthropic.Beta.BetaMessageParam[] = [
      { role: 'user', content: prompt.question },
    ];

    const thoughts: string[] = [];
    const answerParts: string[] = [];
    const sources = new Map<string, string>();
    const modelsUsed = new Set<string>();
    let tokensIn = 0;
    let tokensOut = 0;
    let cacheRead = 0;
    let cacheWrite = 0;
    let container: string | undefined;

    this.logger.log(`Claude request: ${model} (tier ${quality})`);

    for (let turn = 0; turn <= MAX_RESUMES; turn++) {
      const stream = this.client.beta.messages.stream({
        model,
        max_tokens: isOpus ? 64000 : 32000,
        system,
        messages,
        ...(tools.length ? { tools } : {}),
        // Prompt caching, only for the web-search tiers. One research call
        // runs several search iterations inside the API, and each iteration
        // re-reads the whole prefix (system, question, earlier search results).
        // With caching on, those re-reads bill at the cache-read rate and the
        // API adds its own cache writes after each search result. One-shot text
        // tiers stay uncached: a cache write there would cost 1.25x for nothing.
        ...(tools.length
          ? { cache_control: { type: 'ephemeral' as const } }
          : {}),
        // Thinking is adaptive by default; show the summary for research so
        // the note can keep its "thinking process".
        ...(isLocalText
          ? {}
          : { thinking: { type: 'adaptive', display: 'summarized' } }),
        output_config: { effort },
        ...(container ? { container } : {}),
        // Opus and Sonnet: if a safety classifier declines, the API re-runs
        // the request on a fallback model it picks. Haiku has no fallback.
        ...(isHaiku
          ? {}
          : {
              betas: ['server-side-fallback-2026-07-01'],
              fallbacks: 'default' as const,
            }),
      });
      const response = await stream.finalMessage();

      modelsUsed.add(response.model);
      tokensIn +=
        (response.usage.input_tokens ?? 0) +
        (response.usage.cache_read_input_tokens ?? 0) +
        (response.usage.cache_creation_input_tokens ?? 0);
      tokensOut += response.usage.output_tokens ?? 0;
      cacheRead += response.usage.cache_read_input_tokens ?? 0;
      cacheWrite += response.usage.cache_creation_input_tokens ?? 0;
      if (response.container?.id) container = response.container.id;

      for (const block of response.content) {
        if (block.type === 'text') {
          answerParts.push(block.text);
          for (const c of block.citations ?? []) {
            if (c.type === 'web_search_result_location' && c.url) {
              sources.set(c.url, c.title ?? c.url);
            }
          }
        } else if (block.type === 'thinking' && block.thinking) {
          thoughts.push(block.thinking);
        } else if (
          block.type === 'web_search_tool_result' &&
          Array.isArray(block.content)
        ) {
          for (const r of block.content) sources.set(r.url, r.title);
        }
      }

      if (response.stop_reason === 'refusal') {
        this.logger.warn(
          `Claude declined (${response.stop_details?.category ?? 'unknown'}) on ${model}`,
        );
        throw new Error('The model declined to answer this request');
      }
      if (response.stop_reason !== 'pause_turn') break;
      // Server-side search loop paused: send the turn back unchanged and the
      // API resumes where it stopped.
      messages.push({ role: 'assistant', content: response.content });
    }

    this.logger.log(
      `Claude usage: ${model} (tier ${quality}) in=${tokensIn} (cache read ${cacheRead}, cache write ${cacheWrite}) out=${tokensOut}`,
    );

    // Keep the daily background cap meaningful: count research calls (not the
    // small local text tasks), as the Gemini free tier did.
    if (freeOnly && !isLocalText) {
      await this.budgetService.record(1);
    }

    return {
      provider: 'anthropic',
      models: [...modelsUsed],
      answerMarkdown: answerParts.join(''),
      // Same shape as Gemini's grounding metadata, so the UI's source list
      // and the stored notes need no second format.
      groundingMetadata: sources.size
        ? {
            groundingChunks: [...sources].map(([uri, title]) => ({
              web: { uri, title },
            })),
          }
        : undefined,
      thoughts: thoughts.length ? JSON.stringify(thoughts) : undefined,
      tokensIn,
      tokensOut,
    };
  }
}
