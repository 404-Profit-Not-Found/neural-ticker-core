import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import {
  AnthropicProvider,
  CLAUDE_HAIKU_MODEL,
  CLAUDE_OPUS_MODEL,
  CLAUDE_SONNET_MODEL,
} from './anthropic.provider';
import { LlmBudgetService } from '../llm-budget.service';
import { LlmUnavailableException } from '../llm-unavailable.exception';
import { ResearchPrompt } from '../llm.types';

jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn(),
}));

describe('AnthropicProvider', () => {
  let stream: jest.Mock;
  let record: jest.Mock;

  const message = (over: Record<string, unknown> = {}) => ({
    model: CLAUDE_SONNET_MODEL,
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: 'answer' }],
    usage: { input_tokens: 10, output_tokens: 5 },
    ...over,
  });

  const make = (apiKey: string | null = 'sk-test') => {
    const config = {
      get: jest.fn((key: string) =>
        key === 'anthropic.apiKey' ? apiKey : undefined,
      ),
    } as unknown as ConfigService;
    return new AnthropicProvider(config, {
      record,
    } as unknown as LlmBudgetService);
  };

  const prompt = (over: Partial<ResearchPrompt> = {}): ResearchPrompt => ({
    question: 'q',
    tickers: ['NVDA'],
    numericContext: {},
    ...over,
  });
  const sent = (i = 0) => stream.mock.calls[i][0];

  beforeEach(() => {
    stream = jest.fn();
    record = jest.fn().mockResolvedValue(undefined);
    (Anthropic as unknown as jest.Mock).mockClear().mockImplementation(() => ({
      beta: { messages: { stream } },
    }));
  });

  const answers = (...msgs: Record<string, unknown>[]) => {
    for (const m of msgs) {
      stream.mockReturnValueOnce({ finalMessage: () => Promise.resolve(m) });
    }
  };

  it('is "not configured" without ANTHROPIC_API_KEY', async () => {
    const provider = make(null);
    expect(provider.isConfigured()).toBe(false);
    await expect(provider.generate(prompt())).rejects.toBeInstanceOf(
      LlmUnavailableException,
    );
  });

  it.each([
    ['deep', CLAUDE_OPUS_MODEL],
    ['high', CLAUDE_OPUS_MODEL],
    ['medium', CLAUDE_SONNET_MODEL],
    ['low', CLAUDE_HAIKU_MODEL],
    ['extraction', CLAUDE_HAIKU_MODEL],
    ['cron', CLAUDE_HAIKU_MODEL],
    ['summary', CLAUDE_HAIKU_MODEL],
    ['recommendation', CLAUDE_HAIKU_MODEL],
    ['scoring', CLAUDE_HAIKU_MODEL],
  ] as const)('tier %s runs on %s', (tier, model) => {
    expect(make().resolveModel(tier)).toBe(model);
  });

  it('research searches the web and returns its sources like Gemini grounding', async () => {
    answers(
      message({
        model: CLAUDE_OPUS_MODEL,
        content: [
          { type: 'thinking', thinking: 'plan' },
          { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
          {
            type: 'web_search_tool_result',
            tool_use_id: 's1',
            content: [
              {
                type: 'web_search_result',
                url: 'https://a.example',
                title: 'A',
              },
            ],
          },
          { type: 'text', text: 'NVDA is fine.' },
        ],
      }),
    );

    const result = await make().generate(prompt({ quality: 'deep' }));

    expect(sent().model).toBe(CLAUDE_OPUS_MODEL);
    expect(sent().tools).toEqual([
      expect.objectContaining({
        type: 'web_search_20260318',
        name: 'web_search',
      }),
    ]);
    expect(sent().fallbacks).toBe('default');
    // Search iterations re-read the prefix: cached.
    expect(sent().cache_control).toEqual({ type: 'ephemeral' });
    expect(result).toMatchObject({
      provider: 'anthropic',
      models: [CLAUDE_OPUS_MODEL],
      answerMarkdown: 'NVDA is fine.',
      groundingMetadata: {
        groundingChunks: [{ web: { uri: 'https://a.example', title: 'A' } }],
      },
      thoughts: JSON.stringify(['plan']),
      tokensIn: 10,
      tokensOut: 5,
    });
  });

  it('local text tasks never search the web', async () => {
    answers(message({ model: CLAUDE_HAIKU_MODEL }));

    await make().generate(prompt({ quality: 'scoring' }));

    expect(sent().model).toBe(CLAUDE_HAIKU_MODEL);
    expect(sent().tools).toBeUndefined();
    expect(sent().fallbacks).toBeUndefined();
    // One-shot call: a cache write would only add cost.
    expect(sent().cache_control).toBeUndefined();
  });

  it('resumes a paused search turn by sending it back unchanged', async () => {
    const paused = [
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
    ];
    answers(
      message({ stop_reason: 'pause_turn', content: paused }),
      message({ content: [{ type: 'text', text: 'done' }] }),
    );

    const result = await make().generate(prompt({ quality: 'medium' }));

    expect(stream).toHaveBeenCalledTimes(2);
    expect(sent(1).messages).toEqual([
      { role: 'user', content: 'q' },
      { role: 'assistant', content: paused },
    ]);
    expect(result.answerMarkdown).toBe('done');
    expect(result.tokensIn).toBe(20);
  });

  it('a refusal is an error, not an empty note', async () => {
    answers(message({ stop_reason: 'refusal', content: [] }));
    await expect(make().generate(prompt())).rejects.toThrow('declined');
  });

  it("ignores the user's stored key (it is a Gemini key)", async () => {
    answers(message());
    await make().generate(prompt({ apiKey: 'AIza-user-gemini-key' }));
    expect(Anthropic).toHaveBeenCalledTimes(1);
    expect(Anthropic).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'sk-test' }),
    );
  });

  describe('free-only (background) calls', () => {
    it('count research calls against the daily background cap', async () => {
      answers(message());
      await make().generate(prompt({ quality: 'medium', freeOnly: true }));
      expect(record).toHaveBeenCalledWith(1);
    });

    it('do not count the small local text tasks', async () => {
      answers(message());
      await make().generate(prompt({ quality: 'scoring', freeOnly: true }));
      expect(record).not.toHaveBeenCalled();
    });

    it('never run on Opus', async () => {
      await expect(
        make().generate(prompt({ quality: 'deep', freeOnly: true })),
      ).rejects.toThrow('free-only');
      expect(stream).not.toHaveBeenCalled();
    });

    it('interactive (paid) calls are not counted', async () => {
      answers(message());
      await make().generate(prompt({ quality: 'medium' }));
      expect(record).not.toHaveBeenCalled();
    });
  });
});
