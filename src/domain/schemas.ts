import { z } from 'zod';
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  APPLICATION_TYPES,
  CLOSE_REASONS,
  RECURRENCES,
  TASK_CATEGORIES,
  TASK_STATUSES,
  WORK_MODELS,
} from './enums';

/** Dia no calendário local, sem hora: `2026-12-19`. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Data inválida');

/** Hora local: `14:30`. */
export const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida');

/** Instante absoluto em ISO 8601 (UTC), usado em createdAt, updatedAt etc. */
export const instantSchema = z.iso.datetime({ offset: true });

const optionalText = (max: number) => z.string().trim().max(max).optional();

/** Campos que todo registro tem. `deletedAt` marca exclusão (lápide) para mesclar e sincronizar. */
export const baseEntitySchema = z.object({
  id: z.string().min(1).max(100),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  deletedAt: instantSchema.optional(),
  /** Registro criado pelo botão de dados de demonstração. */
  isDemo: z.boolean().optional(),
});

export const statusChangeSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  at: instantSchema,
});

export const applicationFieldsSchema = z.object({
  company: z.string().trim().min(1, 'Informe a empresa').max(120),
  role: z.string().trim().min(1, 'Informe a vaga').max(160),
  url: z
    .url({ protocol: /^https?$/, message: 'Link inválido' })
    .max(2000)
    .optional(),
  source: z.enum(APPLICATION_SOURCES),
  type: z.enum(APPLICATION_TYPES),
  workModel: z.enum(WORK_MODELS),
  location: optionalText(120),
  status: z.enum(APPLICATION_STATUSES),
  appliedDate: localDateSchema.optional(),
  deadlineDate: localDateSchema.optional(),
  deadlineTime: localTimeSchema.optional(),
  salaryExpectation: optionalText(120),
  referral: optionalText(120),
  closeReason: z.enum(CLOSE_REASONS).optional(),
  notes: optionalText(5000),
  jobDescription: optionalText(20000),
  /** Versão do currículo usada nesta candidatura. */
  resumeId: z.string().min(1).optional(),
});

export const applicationSchema = baseEntitySchema.extend({
  ...applicationFieldsSchema.shape,
  statusHistory: z.array(statusChangeSchema).max(200),
});

export const taskFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(200),
  description: optionalText(5000),
  category: z.enum(TASK_CATEGORIES),
  status: z.enum(TASK_STATUSES),
  dueDate: localDateSchema.optional(),
  dueTime: localTimeSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  completedAt: instantSchema.optional(),
  recurrence: z.enum(RECURRENCES),
  /** Tarefa original quando esta é uma revisão criada por "Revisar depois". */
  reviewOf: z.string().min(1).optional(),
  /** Próxima ocorrência já gerada (evita duplicar ao concluir de novo). */
  nextOccurrenceId: z.string().min(1).optional(),
});

export const taskSchema = baseEntitySchema.extend(taskFieldsSchema.shape);

/** Tipos de arquivo aceitos para currículo. */
export const RESUME_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.oasis.opendocument.text',
  'text/plain',
] as const;

/** Tamanho máximo de cada arquivo de currículo (5 MB). */
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

/** Uma versão do currículo (os bytes do arquivo ficam guardados à parte). */
export const resumeSchema = baseEntitySchema.extend({
  name: z.string().trim().min(1, 'Dê um nome para esta versão').max(120),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(RESUME_MIME_TYPES),
  size: z.number().int().min(1).max(RESUME_MAX_BYTES),
  notes: optionalText(2000),
});

/** Arquivo de currículo dentro do backup, em base64. */
export const resumeFileBackupSchema = z.object({
  id: z.string().min(1),
  dataBase64: z.string().max(Math.ceil((RESUME_MAX_BYTES * 4) / 3) + 8),
});

export const pinSchema = z.object({
  hash: z.string().min(1),
  salt: z.string().min(1),
  iterations: z.number().int().min(1),
});

export const settingsSchema = z.object({
  dailyGoal: z.number().int().min(1).max(100),
  /** Minutos antes do prazo para os lembretes do .ics. */
  icsReminders: z.array(z.number().int().min(0).max(20160)).max(5),
  updatedAt: instantSchema,
  /** Específico do aparelho: não vai no backup. */
  lastBackupAt: instantSchema.optional(),
  /** Específico do aparelho: não vai no backup. */
  pin: pinSchema.optional(),
});

/** Configurações que viajam no backup (sem PIN e sem data do último backup). */
export const backupSettingsSchema = settingsSchema.pick({
  dailyGoal: true,
  icsReminders: true,
  updatedAt: true,
});

export const BACKUP_SCHEMA_VERSION = 1;

export const backupSchema = z.object({
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: instantSchema,
  app: z.literal('painel-de-carreira').optional(),
  applications: z.array(applicationSchema),
  tasks: z.array(taskSchema),
  resumes: z.array(resumeSchema).default([]),
  resumeFiles: z.array(resumeFileBackupSchema).default([]),
  settings: backupSettingsSchema,
});
