import type {
  Application,
  Assessment,
  BackupData,
  BaseEntity,
  Discipline,
  Gap,
  Mistake,
  EntityPatch,
  NewEntity,
  Resume,
  Settings,
  Task,
  Topic,
  Track,
} from '../domain/types';

/**
 * Contratos de armazenamento. Nada aqui conhece o Dexie: uma implementação
 * com Supabase (ou outra) só precisa cumprir estas interfaces.
 */

export type ImportMode = 'replace' | 'merge';
export type Unsubscribe = () => void;

export interface EntityRepository<T extends BaseEntity> {
  /** Registros ativos (sem os excluídos). */
  list(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  create(data: NewEntity<T>): Promise<T>;
  update(id: string, patch: EntityPatch<T>): Promise<T>;
  /** Exclui o registro (como lápide, para a exclusão também valer ao mesclar/sincronizar). */
  remove(id: string): Promise<void>;
  /** Chama `listener` com a lista ativa agora e a cada mudança. */
  watch(listener: (items: T[]) => void, onError?: (error: unknown) => void): Unsubscribe;
  /** Todos os registros, inclusive lápides. */
  exportAll(): Promise<T[]>;
  /** `replace` troca tudo; `merge` junta por id e vence o `updatedAt` mais recente. */
  importAll(items: T[], mode: ImportMode): Promise<void>;
}

export type ApplicationRepository = EntityRepository<Application>;
export type TaskRepository = EntityRepository<Task>;

/** Arquivo guardado de um currículo. */
export interface StoredFile {
  data: ArrayBuffer;
  mimeType: string;
}

export interface ResumeRepository extends EntityRepository<Resume> {
  /** Cria a versão do currículo e guarda o arquivo, tudo ou nada. */
  createWithFile(data: NewEntity<Resume>, file: ArrayBuffer): Promise<Resume>;
  getFile(id: string): Promise<StoredFile | undefined>;
}

export type SettingsPatch = Partial<Omit<Settings, 'updatedAt'>>;

export interface SettingsRepository {
  get(): Promise<Settings>;
  update(patch: SettingsPatch): Promise<Settings>;
  watch(listener: (settings: Settings) => void, onError?: (error: unknown) => void): Unsubscribe;
}

/** Ponto de entrada do armazenamento usado pela interface. */
export interface DataStore {
  applications: ApplicationRepository;
  tasks: TaskRepository;
  resumes: ResumeRepository;
  tracks: EntityRepository<Track>;
  topics: EntityRepository<Topic>;
  mistakes: EntityRepository<Mistake>;
  gaps: EntityRepository<Gap>;
  disciplines: EntityRepository<Discipline>;
  assessments: EntityRepository<Assessment>;
  settings: SettingsRepository;
  /** Monta o backup completo. */
  exportBackup(now: Date): Promise<BackupData>;
  /** Aplica um backup já validado, tudo ou nada. */
  importBackup(data: BackupData, mode: ImportMode): Promise<void>;
  /** Remove os registros marcados como demonstração. */
  removeDemoData(): Promise<void>;
}
