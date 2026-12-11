import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

export enum LlmProvider {
  OPENAI = 'openai',
  GEMINI = 'gemini',
  ANTHROPIC = 'anthropic',
  ENSEMBLE = 'ensemble',
  MANUAL = 'manual',
}

export enum ResearchStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

/** Outcome of one best-effort enrichment step run after a note completes. */
export type EnrichmentStepStatus = 'ok' | 'failed' | 'skipped';

/**
 * Per-step enrichment outcome for a research note. A step that is absent never
 * ran (the note predates the column, was uploaded manually, or the research
 * itself failed before enrichment).
 */
export type EnrichmentStatus = Partial<
  Record<
    | 'title'
    | 'quality'
    | 'risk_analysis'
    | 'financials'
    // Set once the rescore job (ResearchService.rescoreUngradedNotes) has
    // graded the note again, so it is never picked twice.
    | 'quality_rescore',
    EnrichmentStepStatus
  >
>;

@Index('idx_research_notes_user_content_hash', ['user_id', 'content_hash'])
@Entity('research_notes')
export class ResearchNote {
  @ApiProperty({ example: '1' })
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @Column({ type: 'uuid' })
  request_id: string;

  @ApiProperty({ example: ['AAPL', 'MSFT'] })
  @Column({ type: 'text', array: true })
  tickers: string[];

  @ApiProperty({ example: 'What is the long term outlook?' })
  @Column({ type: 'text' })
  question: string;

  @ApiProperty({ enum: LlmProvider, example: LlmProvider.OPENAI })
  @Column({ type: 'enum', enum: LlmProvider })
  provider: LlmProvider;

  @ApiProperty({ example: 'deep', required: false })
  @Column({ type: 'text', default: 'medium' })
  quality: string;

  @ApiProperty({ example: ['gpt-4'] })
  @Column({ type: 'text', array: true, default: '{}' })
  models_used: string[];

  @ApiProperty({
    example: 'NVDA Earnings Beat: AI Chip Demand Surge Analysis',
    description: 'Auto-generated title reflecting key findings',
  })
  @Column({ type: 'text', nullable: true })
  title: string;

  @ApiProperty({ example: 'Based on recent earnings...' })
  @Column({ type: 'text', nullable: true })
  answer_markdown: string;

  @ApiProperty({
    description: 'Complete original LLM response with all metadata',
  })
  @Column({ type: 'text', nullable: true })
  full_response: string;

  @ApiProperty()
  @Column({ type: 'jsonb', default: {} })
  numeric_context: Record<string, any>;

  @ApiProperty({
    description: 'Google Search grounding metadata from Gemini',
  })
  @Column({ type: 'jsonb', nullable: true })
  grounding_metadata: Record<string, any>;

  @ApiProperty({
    description: 'Chain of thought reasoning process (if available)',
  })
  @Column({ type: 'text', nullable: true })
  thinking_process: string | null;

  @ApiProperty({ example: 1500, description: 'Input tokens used' })
  @Column({ type: 'integer', nullable: true })
  tokens_in: number | null;

  @ApiProperty({ example: 3000, description: 'Output tokens used' })
  @Column({ type: 'integer', nullable: true })
  tokens_out: number | null;

  @ApiProperty({ enum: ResearchStatus, default: ResearchStatus.PENDING })
  @Column({
    type: 'enum',
    enum: ResearchStatus,
    default: ResearchStatus.PENDING,
  })
  status: ResearchStatus;

  @ApiProperty({ required: false })
  @Column({ type: 'text', nullable: true })
  error: string;

  @ApiProperty({ description: 'ID of the user who requested this research' })
  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ApiProperty({ example: 85, description: 'Universal Quality Score (0-100)' })
  @Column({ type: 'integer', nullable: true })
  quality_score: number | null;

  @ApiProperty({ example: 'Purple', description: 'Rarity Tier based on score' })
  @Column({ type: 'text', nullable: true })
  rarity: string | null;

  @ApiProperty({
    description:
      'SHA-256 of the normalized note content; used to dedup re-uploads ' +
      'and block contribution-credit farming (H10/M11).',
    required: false,
  })
  @Column({ type: 'varchar', length: 64, nullable: true })
  content_hash: string | null;

  @ApiProperty({
    description:
      'Outcome of each post-completion enrichment step (title, quality, ' +
      'risk_analysis, financials). A COMPLETED note can still have failed ' +
      'steps — the steps are best-effort (H4).',
    required: false,
    example: { title: 'ok', quality: 'ok', risk_analysis: 'failed' },
  })
  @Column({ type: 'jsonb', nullable: true })
  enrichment_status: EnrichmentStatus | null;

  // NOT eager: an eager relation rides along on every find() and puts the
  // author's whole `users` row (email, preferences/API keys) into whatever
  // returns the note. Readers that show the author join it explicitly and
  // select the public columns only (see ResearchService).
  @ManyToOne('User', 'research_notes', {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'user_id' })
  user: any;

  @ApiProperty()
  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @ApiProperty()
  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
