import { z } from 'zod';
import { mergeById } from './merge';
import { BACKUP_SCHEMA_VERSION, backupSchema } from './schemas';
import type {
  Application,
  BackupData,
  BackupSettings,
  Gap,
  Mistake,
  Resume,
  ResumeFileBackup,
  Settings,
  Task,
  Topic,
  Track,
} from './types';

export interface DataSnapshot {
  applications: Application[];
  tasks: Task[];
  resumes: Resume[];
  tracks: Track[];
  topics: Topic[];
  mistakes: Mistake[];
  gaps: Gap[];
  settings: Settings;
}

/** Monta o arquivo de backup. PIN e data do último backup ficam fora (são do aparelho). */
export function buildBackup(
  snapshot: DataSnapshot,
  resumeFiles: ResumeFileBackup[],
  now: Date,
): BackupData {
  const { dailyGoal, icsReminders, updatedAt } = snapshot.settings;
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
    mistakes: snapshot.mistakes,
    gaps: snapshot.gaps,
    settings: { dailyGoal, icsReminders, updatedAt },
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
  mistakes: 'diário de erros',
  gaps: 'lacunas',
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
  const { applications, tasks, resumes, tracks, topics, mistakes, gaps } = result.data;
  if (![applications, tasks, resumes, tracks, topics, mistakes, gaps].every(ids)) {
    return { ok: false, error: 'Backup inválido: há registros com id repetido.' };
  }
  const resumeIds = new Set(result.data.resumes.map((r) => r.id));
  if (result.data.resumeFiles.some((f) => !resumeIds.has(f.id))) {
    return { ok: false, error: 'Backup inválido: há arquivo de currículo sem cadastro.' };
  }
  return { ok: true, data: result.data };
}

export interface BackupSummary {
  exportedAt: string;
  applications: number;
  tasks: number;
  resumes: number;
  tracks: number;
  topics: number;
  mistakes: number;
  gaps: number;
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
    mistakes: data.mistakes.filter((m) => !m.deletedAt).length,
    gaps: data.gaps.filter((g) => !g.deletedAt).length,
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
      mistakes: incoming.mistakes,
      gaps: incoming.gaps,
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
    mistakes: mergeById(current.mistakes, incoming.mistakes),
    gaps: mergeById(current.gaps, incoming.gaps),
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
  const incomingById = new Map(incoming.resumes.map((r) => [r.id, r]));
  return new Set(
    result.resumes.filter((r) => !r.deletedAt && incomingById.get(r.id) === r).map((r) => r.id),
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
