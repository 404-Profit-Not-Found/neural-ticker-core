export type ModelTier = 'low' | 'medium' | 'high' | 'deep';
export type ResearchProvider = 'gemini' | 'anthropic' | 'openai' | 'ensemble';

export interface ModelOption {
    key: string;
    label: string;
    provider: ResearchProvider;
    quality: ModelTier;
    speed: string;
    accuracy: string;
    description: string;
    defaultQuestion?: string;
}

// Research: Claude Sonnet 5.5 for everyone (the free-tier option), and the
// two Pro options, Claude Opus 5.5 and Gemini 4 Neon. Older Gemini keys
// (flash-lite, flash, argon) are still understood by the backend, so notes and
// links that carry them keep working.
export const MODEL_OPTIONS: ModelOption[] = [
    {
        key: 'claude-sonnet-5-5',
        label: 'Claude Sonnet 5.5',
        provider: 'anthropic',
        quality: 'medium',
        speed: '≈20s',
        accuracy: 'Balanced',
        description: 'Fast, thorough research with live web search. Included in the free plan.',
        defaultQuestion: 'Give me a concise but detailed analysis for {ticker}',
    },
    {
        key: 'claude-opus-5-5',
        label: 'Claude Opus 5.5',
        provider: 'anthropic',
        quality: 'deep',
        speed: '≈60s',
        accuracy: 'Maximum Depth',
        description: "Anthropic's flagship for deep research and complex reasoning.",
        defaultQuestion: 'Conduct a comprehensive deep dive into {ticker}, analyzing risks, catalysts, and competitive landscape.',
    },
    {
        key: 'gemini-4-neon',
        label: 'Gemini 4 Neon',
        provider: 'gemini',
        quality: 'deep',
        speed: '≈30s',
        accuracy: 'Maximum Depth',
        description: "Google's newest flagship, grounded in Google Search.",
        defaultQuestion: 'Conduct a comprehensive deep dive into {ticker}, analyzing risks, catalysts, and competitive landscape.',
    },
];
