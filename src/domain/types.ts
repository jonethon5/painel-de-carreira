import type { z } from 'zod';
import type {
  applicationFieldsSchema,
  applicationSchema,
  backupSchema,
  backupSettingsSchema,
  baseEntitySchema,
  pinSchema,
  resumeFileBackupSchema,
  resumeSchema,
  settingsSchema,
  statusChangeSchema,
  taskFieldsSchema,
  taskSchema,
} from './schemas';

export type BaseEntity = z.infer<typeof baseEntitySchema>;
export type StatusChange = z.infer<typeof statusChangeSchema>;

export type Application = z.infer<typeof applicationSchema>;
/** Dados que o formulário preenche. */
export type ApplicationFields = z.infer<typeof applicationFieldsSchema>;

export type Task = z.infer<typeof taskSchema>;
export type TaskFields = z.infer<typeof taskFieldsSchema>;

export type Resume = z.infer<typeof resumeSchema>;
export type ResumeFileBackup = z.infer<typeof resumeFileBackupSchema>;

export type PinHash = z.infer<typeof pinSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type BackupSettings = z.infer<typeof backupSettingsSchema>;
export type BackupData = z.infer<typeof backupSchema>;

/** Campos que o armazenamento controla sozinho. */
export type ManagedField = 'id' | 'createdAt' | 'updatedAt' | 'deletedAt';

/** Dados para criar um registro (o repositório gera id e datas). */
export type NewEntity<T extends BaseEntity> = Omit<T, ManagedField>;

/** Alteração parcial de um registro. */
export type EntityPatch<T extends BaseEntity> = Partial<Omit<T, ManagedField>>;

export const DEFAULT_SETTINGS: Omit<Settings, 'updatedAt'> = {
  dailyGoal: 10,
  icsReminders: [60, 1440],
};
