import { Badge } from "./badge"
import { cn } from "../../lib/api"
import { Brain } from "lucide-react"

interface ModelBadgeProps {
    model: string;
    rarity?: string;
    className?: string;
    showIcon?: boolean;
}

/**
 * Research tiers, lowest first, as the backend's QualityScoringService assigns
 * them from the note's quality score, with the colour each one shows in:
 * Poor (gray), Common (white), Uncommon (green), Rare (blue), Epic (purple),
 * Legendary (gold).
 */
const RESEARCH_TIERS = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const;
type ResearchTier = (typeof RESEARCH_TIERS)[number];

/** Normalizes a stored rarity, including the old colour names, to a tier. */
const getDisplayRarity = (rarity: string): string => {
    const legacyMap: Record<string, ResearchTier> = {
        'Gray': 'Poor',
        'Grey': 'Poor',
        'White': 'Common',
        'Green': 'Uncommon',
        'Blue': 'Rare',
        'Purple': 'Epic',
        'Gold': 'Legendary'
    };

    const normalized = rarity.charAt(0).toUpperCase() + rarity.slice(1).toLowerCase();
    return legacyMap[normalized] || normalized;
};

const RARITY_STYLES: Record<string, string> = {
    Legendary: 'bg-yellow-500/10 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400',
    Epic: 'bg-purple-500/10 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
    Rare: 'bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    Uncommon: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    Common: 'bg-white text-slate-700 dark:bg-white/10 dark:text-slate-100',
    Poor: 'bg-muted/50 text-muted-foreground',
};

const TIER_COLOUR: Record<string, string> = {
    Legendary: 'Gold',
    Epic: 'Purple',
    Rare: 'Blue',
    Uncommon: 'Green',
    Common: 'White',
    Poor: 'Gray',
};

const TIER_DOT: Record<string, string> = {
    Legendary: 'bg-yellow-500',
    Epic: 'bg-purple-500',
    Rare: 'bg-blue-500',
    Uncommon: 'bg-emerald-500',
    Common: 'bg-white ring-1 ring-slate-300 dark:ring-slate-500',
    Poor: 'bg-slate-400',
};

interface ResearchTierBadgeProps {
    rarity?: string | null;
    score?: number | string | null;
    className?: string;
}

/**
 * The research tier as a labelled tag (name plus colour dot), for places with
 * room to spell it out, such as the research page header. Renders nothing for
 * a note that has not been graded yet.
 */
export function ResearchTierBadge({ rarity, score, className }: ResearchTierBadgeProps) {
    if (!rarity) return null;
    const tier = getDisplayRarity(rarity);
    if (!(RESEARCH_TIERS as readonly string[]).includes(tier)) return null;

    const numericScore = score === null || score === undefined ? NaN : Number(score);
    const scoreText = Number.isFinite(numericScore) ? ` · quality ${Math.round(numericScore)}/100` : '';

    return (
        <Badge
            variant="outline"
            title={`${tier} research tier (${TIER_COLOUR[tier]})${scoreText}`}
            data-tier={tier}
            className={cn(
                "gap-1.5 px-1.5 text-[11px] font-medium normal-case tracking-normal",
                RARITY_STYLES[tier],
                className
            )}
        >
            <span className={cn("h-2 w-2 shrink-0 rounded-full", TIER_DOT[tier])} aria-hidden />
            {tier}
        </Badge>
    );
}

/**
 * The model that produced a piece of research. The tint encodes the note's
 * research tier (rarity); the tooltip spells both out so the colour is never
 * the only carrier of meaning.
 */
export function ModelBadge({ model, rarity, className, showIcon = true }: ModelBadgeProps) {
    if (!model) return null;

    const displayRarity = rarity ? getDisplayRarity(rarity) : 'Common';
    const tint = (rarity && RARITY_STYLES[displayRarity]) || 'bg-muted/50 text-muted-foreground';
    const title = rarity ? `Model: ${model} · ${displayRarity} research tier` : `Model: ${model}`;

    return (
        <Badge
            variant="outline"
            title={title}
            className={cn(
                // Model ids are identifiers, not words: keep their own casing.
                "max-w-full gap-1.5 px-1.5 text-[11px] font-medium normal-case tracking-normal",
                tint,
                className
            )}
        >
            {showIcon && <Brain className="h-3 w-3 shrink-0" aria-hidden />}
            <span className="truncate">{model}</span>
        </Badge>
    );
}
