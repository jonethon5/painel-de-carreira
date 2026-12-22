import { z } from 'zod';
import { migrateBackupExercises } from './exerciseMigration';
import { migrateBackupTopicSources } from './topicSources';
import { mergeById } from './merge';
import { BACKUP_SCHEMA_VERSION, backupSchema } from './schemas';
import type {
  Application,
  Assessment,
  BackupData,
  BackupSettings,
  Discipline,
  Exercise,
  Gap,
  Material,
  MaterialFileBackup,
  Mistake,
  Project,
  Resume,
  ResumeFileBackup,
  Settings,
  Task,
  Term,
  Topic,
  Track,
} from './types';

export interface DataSnapshot {
  applications: Application[];
  tasks: Task[];
  resumes: Resume[];
  tracks: Track[];
  topics: Topic[];
  exercises: Exercise[];
  terms: Term[];
  projects: Project[];
  mistakes: Mistake[];
  gaps: Gap[];
  disciplines: Discipline[];
  assessments: Assessment[];
  materials: Material[];
  settings: Settings;
}

/** Monta o arquivo de backup. PIN e data do último backup ficam fora (são do aparelho). */
export function buildBackup(
  snapshot: DataSnapshot,
  resumeFiles: ResumeFileBackup[],
  now: Date,
  materialFiles: MaterialFileBackup[] = [],
): BackupData {
  const {
    dailyGoal,
    icsReminders,
    college,
    studyLimits,
    termAreas,
    githubUser,
    githubIgnored,
    projectStaleDays,
    updatedAt,
  } = snapshot.settings;
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    app: 'painel-de-carreira',
    applications: snapshot.applications,
    tasks: snapshot.tasks,
    resumes: snapshot.resumes,
    resumeFiles,
    tracks: snapshot.tracks,
    topics: snapshot.topics,
    exercises: snapshot.exercises,
    terms: snapshot.terms,
    projects: snapshot.projects,
    mistakes: snapshot.mistakes,
    gaps: snapshot.gaps,
    disciplines: snapshot.disciplines,
    assessments: snapshot.assessments,
    materials: snapshot.materials,
    materialFiles,
    settings: {
      dailyGoal,
      icsReminders,
      college,
      studyLimits,
      termAreas,
      githubUser,
      githubIgnored,
      projectStaleDays,
      updatedAt,
    },
  };
}

export function backupFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `painel-de-carreira-backup-${stamp}.json`;
}

export type ParseBackupResult = { ok: true; data: BackupData } | { ok: false; error: string };

const FIELD_NAMES: Record<string, string> = {
  applications: 'candidaturas',
  tasks: 'tarefas',
  resumes: 'currículos',
  resumeFiles: 'arquivos de currículo',
  tracks: 'trilhas',
  topics: 'tópicos',
  exercises: 'exercícios',
  terms: 'termos',
  projects: 'projetos',
  mistakes: 'diário de erros',
  gaps: 'lacunas',
  disciplines: 'disciplinas',
  assessments: 'avaliações e trabalhos',
  materials: 'materiais',
  materialFiles: 'arquivos de material',
  settings: 'configurações',
  schemaVersion: 'versão do arquivo',
  exportedAt: 'data de exportação',
};

function describeIssue(issue: z.core.$ZodIssue): string {
  const path = issue.path
    .map((part) =>
      typeof part === 'number' ? `#${part + 1}` : (FIELD_NAMES[String(part)] ?? String(part)),
    )
    .join(' › ');
  return path ? `${path}: ${issue.message}` : issue.message;
}

/** Lê e valida o texto de um arquivo de backup. Nunca lança exceção. */
export function parseBackup(text: string): ParseBackupResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { ok: false, error: 'O arquivo não é um backup do Painel de Carreira.' };
  }
  const version = (json as { schemaVersion?: unknown }).schemaVersion;
  if (version === undefined) {
    return {
      ok: false,
      error: 'O arquivo não é um backup do Painel de Carreira (sem schemaVersion).',
    };
  }
  if (version !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de backup não suportada (${String(version)}). Esta versão do app lê a versão ${BACKUP_SCHEMA_VERSION}.`,
    };
  }
  const result = backupSchema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues.slice(0, 3).map(describeIssue);
    const extra =
      result.error.issues.length > 3 ? ` (e mais ${result.error.issues.length - 3})` : '';
    return { ok: false, error: `Backup inválido. ${issues.join('; ')}${extra}.` };
  }
  const ids = (items: { id: string }[]) => new Set(items.map((i) => i.id)).size === items.length;
  const { applications, tasks, resumes, tracks, topics, mistakes, gaps, disciplines, assessments } =
    result.data;
  const lists = [
    applications,
    tasks,
    resumes,
    tracks,
    topics,
    result.data.exercises,
    result.data.terms,
    result.data.projects,
    mistakes,
    gaps,
  ];
  if (![...lists, disciplines, assessments, result.data.materials].every(ids)) {
    return { ok: false, error: 'Backup inválido: há registros com id repetido.' };
  }
  const resumeIds = new Set(result.data.resumes.map((r) => r.id));
  if (result.data.resumeFiles.some((f) => !resumeIds.has(f.id))) {
    return { ok: false, error: 'Backup inválido: há arquivo de currículo sem cadastro.' };
  }
  const materialIds = new Set(result.data.materials.map((m) => m.id));
  if (result.data.materialFiles.some((f) => !materialIds.has(f.id))) {
    return { ok: false, error: 'Backup inválido: há arquivo de material sem cadastro.' };
  }
  // Backups antigos guardam os exercícios dentro dos tópicos e a "Resposta do Claude" à parte.
  return { ok: true, data: migrateBackupTopicSources(migrateBackupExercises(result.data)) };
}

export interface BackupSummary {
  exportedAt: string;
  applications: number;
  tasks: number;
  resumes: number;
  tracks: number;
  topics: number;
  exercises: number;
  terms: number;
  projects: number;
  mistakes: number;
  gaps: number;
  disciplines: number;
  assessments: number;
  materials: number;
}

/** Quantos registros ativos o backup traz. */
export function summarizeBackup(data: BackupData): BackupSummary {
  return {
    exportedAt: data.exportedAt,
    applications: data.applications.filter((a) => !a.deletedAt).length,
    tasks: data.tasks.filter((t) => !t.deletedAt).length,
    resumes: data.resumes.filter((r) => !r.deletedAt).length,
    tracks: data.tracks.filter((t) => !t.deletedAt).length,
    topics: data.topics.filter((t) => !t.deletedAt).length,
    exercises: data.exercises.filter((e) => !e.deletedAt).length,
    terms: data.terms.filter((t) => !t.deletedAt).length,
    projects: data.projects.filter((p) => !p.deletedAt).length,
    mistakes: data.mistakes.filter((m) => !m.deletedAt).length,
    gaps: data.gaps.filter((g) => !g.deletedAt).length,
    disciplines: data.disciplines.filter((d) => !d.deletedAt).length,
    assessments: data.assessments.filter((a) => !a.deletedAt).length,
    materials: data.materials.filter((m) => !m.deletedAt).length,
  };
}

function applyBackupSettings(current: Settings, incoming: BackupSettings): Settings {
  return { ...current, ...incoming };
}

/**
 * Resultado de importar um backup sobre os dados atuais.
 * - `replace`: fica exatamente o que está no backup.
 * - `merge`: junta por id; vence o `updatedAt` mais recente.
 * Em ambos, PIN e data do último backup do aparelho são preservados.
 */
export function planImport(
  current: DataSnapshot,
  incoming: BackupData,
  mode: 'replace' | 'merge',
): DataSnapshot {
  if (mode === 'replace') {
    return {
      applications: incoming.applications,
      tasks: incoming.tasks,
      resumes: incoming.resumes,
      tracks: incoming.tracks,
      topics: incoming.topics,
      exercises: incoming.exercises,
      terms: incoming.terms,
      projects: incoming.projects,
      mistakes: incoming.mistakes,
      gaps: incoming.gaps,
      disciplines: incoming.disciplines,
      assessments: incoming.assessments,
      materials: incoming.materials,
      settings: applyBackupSettings(current.settings, incoming.settings),
    };
  }
  const settingsAreNewer =
    Date.parse(incoming.settings.updatedAt) > Date.parse(current.settings.updatedAt);
  return {
    applications: mergeById(current.applications, incoming.applications),
    tasks: mergeById(current.tasks, incoming.tasks),
    resumes: mergeById(current.resumes, incoming.resumes),
    tracks: mergeById(current.tracks, incoming.tracks),
    topics: mergeById(current.topics, incoming.topics),
    exercises: mergeById(current.exercises, incoming.exercises),
    terms: mergeById(current.terms, incoming.terms),
    projects: mergeById(current.projects, incoming.projects),
    mistakes: mergeById(current.mistakes, incoming.mistakes),
    gaps: mergeById(current.gaps, incoming.gaps),
    disciplines: mergeById(current.disciplines, incoming.disciplines),
    assessments: mergeById(current.assessments, incoming.assessments),
    materials: mergeById(current.materials, incoming.materials),
    settings: settingsAreNewer
      ? applyBackupSettings(current.settings, incoming.settings)
      : current.settings,
  };
}

/**
 * Ids de currículo cujo arquivo deve vir do backup: os que ficaram com a versão
 * do backup no resultado (substituir: todos; mesclar: os que venceram).
 */
export function resumeFilesToImport(result: DataSnapshot, incoming: BackupData): Set<string> {
  return filesToImport(result.resumes, incoming.resumes);
}

/** O mesmo para os materiais em PDF. */
export function materialFilesToImport(result: DataSnapshot, incoming: BackupData): Set<string> {
  return filesToImport(result.materials, incoming.materials);
}

function filesToImport<T extends { id: string; deletedAt?: string }>(
  result: T[],
  incoming: T[],
): Set<string> {
  const incomingById = new Map(incoming.map((r) => [r.id, r]));
  return new Set(
    result.filter((r) => !r.deletedAt && incomingById.get(r.id) === r).map((r) => r.id),
  );
}

/** Dias desde o último backup, ou `null` se nunca houve backup. */
export function daysSinceBackup(lastBackupAt: string | undefined, now: Date): number | null {
  if (!lastBackupAt) return null;
  return Math.floor((now.getTime() - Date.parse(lastBackupAt)) / 86_400_000);
}

/** Mostrar o aviso de backup? Só depois que houver algum dado. */
export function shouldWarnBackup(
  lastBackupAt: string | undefined,
  hasData: boolean,
  now: Date,
): boolean {
  if (!hasData) return false;
  const days = daysSinceBackup(lastBackupAt, now);
  return days === null || days > 7;
}

/** Há algo seu (fora os dados de exemplo) que valha um backup? */
export function hasUserData(lists: readonly (readonly { isDemo?: boolean }[])[]): boolean {
  return lists.some((list) => list.some((item) => !item.isDemo));
}
