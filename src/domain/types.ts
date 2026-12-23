import type { z } from 'zod';
import type {
  applicationFieldsSchema,
  applicationSchema,
  assessmentFieldsSchema,
  assessmentSchema,
  atsResultSchema,
  backupSchema,
  backupSettingsSchema,
  baseEntitySchema,
  collegeSchema,
  contactSchema,
  disciplineFieldsSchema,
  disciplineSchema,
  exerciseFieldsSchema,
  exerciseSchema,
  gapFieldsSchema,
  gapSchema,
  lessonItemSchema,
  lessonSchema,
  materialFileBackupSchema,
  materialSchema,
  phaseSchema,
  mistakeFieldsSchema,
  mistakeSchema,
  pinSchema,
  githubCommitSchema,
  githubSnapshotSchema,
  projectFieldsSchema,
  projectSchema,
  resumeFileBackupSchema,
  resumeSchema,
  reviewLogEntrySchema,
  reviewQuestionSchema,
  settingsSchema,
  statusChangeSchema,
  studyLimitsSchema,
  studyLinkSchema,
  taskFieldsSchema,
  taskSchema,
  termFieldsSchema,
  termSchema,
  topicExerciseSchema,
  topicSchema,
  trackFieldsSchema,
  trackSchema,
} from './schemas';

export type BaseEntity = z.infer<typeof baseEntitySchema>;
export type StatusChange = z.infer<typeof statusChangeSchema>;

export type Application = z.infer<typeof applicationSchema>;
/** Dados que o formulário preenche. */
export type ApplicationFields = z.infer<typeof applicationFieldsSchema>;
export type ApplicationContact = z.infer<typeof contactSchema>;
export type ApplicationPhase = z.infer<typeof phaseSchema>;

export type Task = z.infer<typeof taskSchema>;
export type TaskFields = z.infer<typeof taskFieldsSchema>;

export type Resume = z.infer<typeof resumeSchema>;
export type AtsResult = z.infer<typeof atsResultSchema>;
export type ResumeFileBackup = z.infer<typeof resumeFileBackupSchema>;
export type Material = z.infer<typeof materialSchema>;
export type MaterialFileBackup = z.infer<typeof materialFileBackupSchema>;

export type Track = z.infer<typeof trackSchema>;
export type TrackFields = z.infer<typeof trackFieldsSchema>;
export type Topic = z.infer<typeof topicSchema>;
export type StudyLink = z.infer<typeof studyLinkSchema>;
export type TopicExercise = z.infer<typeof topicExerciseSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type ExerciseFields = z.infer<typeof exerciseFieldsSchema>;
export type ReviewQuestion = z.infer<typeof reviewQuestionSchema>;
export type ReviewLogEntry = z.infer<typeof reviewLogEntrySchema>;
export type Term = z.infer<typeof termSchema>;
export type TermFields = z.infer<typeof termFieldsSchema>;
export type StudyLimits = z.infer<typeof studyLimitsSchema>;
export type Mistake = z.infer<typeof mistakeSchema>;
export type MistakeFields = z.infer<typeof mistakeFieldsSchema>;
export type Gap = z.infer<typeof gapSchema>;
export type GapFields = z.infer<typeof gapFieldsSchema>;

export type Discipline = z.infer<typeof disciplineSchema>;
export type DisciplineFields = z.infer<typeof disciplineFieldsSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
export type AssessmentFields = z.infer<typeof assessmentFieldsSchema>;
export type College = z.infer<typeof collegeSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type LessonItem = z.infer<typeof lessonItemSchema>;

export type Project = z.infer<typeof projectSchema>;
export type ProjectFields = z.infer<typeof projectFieldsSchema>;
export type GithubSnapshot = z.infer<typeof githubSnapshotSchema>;
export type GithubCommit = z.infer<typeof githubCommitSchema>;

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
