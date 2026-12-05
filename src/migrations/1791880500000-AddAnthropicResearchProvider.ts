import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Research notes can now be written by Claude (provider 'anthropic'): Opus or
 * Sonnet research, picked in the research dialog.
 *
 * Postgres cannot drop a value from an enum type, so down() leaves it; a
 * value no row uses is harmless.
 */
export class AddAnthropicResearchProvider1791880500000 implements MigrationInterface {
  name = 'AddAnthropicResearchProvider1791880500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "research_notes_provider_enum" ADD VALUE IF NOT EXISTS 'anthropic'`,
    );
  }

  public async down(): Promise<void> {
    // Enum values cannot be removed in Postgres; nothing to undo.
  }
}
