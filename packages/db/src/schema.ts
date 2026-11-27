import { bigserial, boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex, uuid, index } from 'drizzle-orm/pg-core';

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  input: jsonb('input').notNull(),
  status: text('status').notNull(), // ANALYZING | ANALYZED | GENERATING | READY | FAILED | BUILDING | BUILT | BUILD_FAILED
  analysis: jsonb('analysis'),
  answers: jsonb('answers'),
  stackLocked: boolean('stack_locked').notNull().default(false),
  stackPackId: text('stack_pack_id').notNull(),
  stackPackVersion: text('stack_pack_version'),
  error: text('error'),
  /** optimistic locking (R-DATA-3) */
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Snapshot bất biến (R-DATA-1). */
export const blueprintVersions = pgTable('blueprint_versions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  blueprint: jsonb('blueprint').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('blueprint_versions_project_version').on(t.projectId, t.version)]);

export const runs = pgTable('runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  blueprintVersionId: uuid('blueprint_version_id').references(() => blueprintVersions.id),
  kind: text('kind').notNull(), // analyze | generate | build
  status: text('status').notNull(), // QUEUED | RUNNING | DONE | FAILED | BUDGET_EXCEEDED | CANCELLING | CANCELLED
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  packVersion: text('pack_version'),
  outDir: text('out_dir'),
  zipPath: text('zip_path'),
  report: jsonb('report'),
  tokensIn: integer('tokens_in').notNull().default(0),
  tokensOut: integer('tokens_out').notNull().default(0),
  durationMs: integer('duration_ms'),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, (t) => [index('runs_project').on(t.projectId)]);

/** Trace từng bước Agent (QUY-TAC-BUILD R-LLM-1/2, Dashboard). */
export const agentSteps = pgTable('agent_steps', {
  id: serial('id').primaryKey(),
  runId: uuid('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  agent: text('agent').notNull(),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  promptVersion: text('prompt_version').notNull(),
  inputHash: text('input_hash').notNull(),
  inputTokens: integer('input_tokens').notNull(),
  outputTokens: integer('output_tokens').notNull(),
  durationMs: integer('duration_ms').notNull(),
  cached: boolean('cached').notNull(),
  attempts: integer('attempts').notNull(),
  status: text('status').notNull(),
  error: text('error'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('agent_steps_run').on(t.runId)]);

export const runEvents = pgTable('run_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  runId: uuid('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  data: jsonb('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('run_events_run').on(t.runId, t.id)]);

export const llmCache = pgTable('llm_cache', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Báo cáo build do gói sinh ra gửi về (`npm run aipco:report -- --upload`) – nguồn cho Dashboard. */
export const buildReports = pgTable('build_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  runId: uuid('run_id').references(() => runs.id, { onDelete: 'set null' }),
  wallMs: integer('wall_ms').notNull(),
  activeMs: integer('active_ms').notNull(),
  tokensTotal: integer('tokens_total').notNull(),
  tasksDone: integer('tasks_done').notNull(),
  tasksTotal: integer('tasks_total').notNull(),
  acceptancePassed: integer('acceptance_passed'),
  acceptanceTotal: integer('acceptance_total'),
  interventions: integer('interventions').notNull(),
  data: jsonb('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('build_reports_project').on(t.projectId)]);
