import {
  pgTable,
  uuid,
  text,
  integer,
  real,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const projectStatus = [
  'uploaded',
  'parsing',
  'parsed',
  'generating_scripts',
  'scripts_ready',
  'generating_audio',
  'audio_ready',
  'composing',
  'completed',
  'error',
] as const;

export type ProjectStatus = (typeof projectStatus)[number];

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    title: text('title').notNull(),
    status: text('status').notNull().default('uploaded').$type<ProjectStatus>(),
    sourceFileKey: text('source_file_key'),
    outputVideoKey: text('output_video_key'),
    voiceId: text('voice_id').notNull().default('Cherry'),
    language: text('language').notNull().default('Chinese'),
    slideCount: integer('slide_count').notNull().default(0),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('idx_projects_user').on(t.userId),
    index('idx_projects_status').on(t.status),
  ]
);

export const slides = pgTable(
  'slides',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    slideNumber: integer('slide_number').notNull(),
    imageKey: text('image_key'),
    script: text('script'),
    audioKey: text('audio_key'),
    audioDuration: real('audio_duration'),
    extractedText: text('extracted_text'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('idx_slides_project').on(t.projectId),
    index('idx_slides_number').on(t.projectId, t.slideNumber),
  ]
);
