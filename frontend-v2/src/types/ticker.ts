
export interface Scenario {
    scenario_type: 'bull' | 'base' | 'bear';
    probability: number;
    description: string;
    price_mid: number;
    price_low: number;
    price_high: number;
    expected_market_cap: number;
    key_drivers: string[];
}

export interface CandlePoint {
    ts: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    source?: string;
}

export interface NewsItem {
    id: string;
    url: string;
    source: string;
    datetime: number;
    headline: string;
    sentiment?: string;
    score?: number;
    summary?: string;
    updated_at?: string;
}

export interface SocialComment {
    id: string;
    /** Public author view — the API never sends an email or account data. */
    user: {
        id?: string;
        nickname?: string;
        avatar_url?: string;
        tier?: string;
    };
    created_at: string;
    content: string;
    parent_id?: string | null;
    replies?: SocialComment[];
    like_count?: number;
    moderation_status?: string; // 'pending' | 'ok' | 'flagged'
}

export interface AnalystRating {
    id: string;
    firm: string;
    analyst_name?: string;
    rating: string;
    price_target?: number;
    rating_date: string;
}

export interface ResearchItem {
    id: string;
    created_at: string;
    status: 'completed' | 'pending' | 'failed' | 'processing';
    /** Why a failed run failed, as the API reports it. */
    error?: string | null;
    question?: string;
    title?: string; // Explicitly adding title
    content?: string;
    /** Public author view — the API never sends an email or account data. */
    user?: {
        id?: string;
        nickname?: string;
        avatar_url?: string;
        tier?: string;
    };
    tickers: string[];
    provider?: string;
    user_id?: string;
    models_used?: string[];
    tokens_in?: number;
    tokens_out?: number;
    updated_at?: string;
    rarity?: string; // 'Poor', 'Common', 'Uncommon', 'Rare', 'Epic' or 'Legendary'
}

export interface TickerData {
    profile: {
        logo_url: string;
        symbol: string;
        exchange: string;
        name: string;
        sector?: string;
        industry?: string;
        web_url?: string;
        description?: string;
        location?: string;
        currency?: string;
    };
    market_data: {
        price: number;
        change_percent: number;
        history?: CandlePoint[];
    };
    risk_analysis: {
        overall_score: number;
        summary: string;
        dimensions: Record<string, number>;
        scenarios: Scenario[];
        catalysts: { description: string }[];
        red_flags: string[];
        // Detailed Risk Breakdown
        financial_risk: number;
        execution_risk: number;
        dilution_risk: number;
        competitive_risk: number;
        regulatory_risk: number;
        upside_percent?: number;
        sentiment?: string;
    };
    fundamentals: {
        // Valuation & Size
        market_cap?: number;
        enterprise_value?: number;
        pe_ratio?: number;
        price_to_book?: number;
        book_value_per_share?: number;
        shares_outstanding?: number;

        // Profitability
        revenue_ttm?: number; // Revenue
        gross_margin?: number;
        operating_margin?: number;
        net_profit_margin?: number;
        roe?: number;
        roa?: number;

        // Financial Strength
        debt_to_equity?: number;
        debt_to_assets?: number;
        current_ratio?: number;
        quick_ratio?: number;
        interest_coverage?: number;
        
        // Growth & Cash Flow
        earnings_growth_yoy?: number;
        free_cash_flow_ttm?: number;

        // Yield & Returns
        dividend_yield?: number;

        // Existing Properties (Keep for compatibility if used)
        cash_on_hand?: number;
        runway_years?: number;
        consensus_rating?: string;
        target_price_avg?: number;
        
        // Market Context
        fifty_two_week_high?: number;
        fifty_two_week_low?: number;
    } | null;
    /** Summary of the latest completed note (no body, no author). */
    notes: Array<Pick<ResearchItem, 'id' | 'title' | 'status' | 'tickers' | 'provider' | 'models_used' | 'rarity' | 'created_at' | 'updated_at'>>;
    ratings?: AnalystRating[];
    watchers: number;
    news?: {
        sentiment?: string;
        score?: number;
        summary?: string;

        updated_at?: string;
        research_id?: string;
    };
}
