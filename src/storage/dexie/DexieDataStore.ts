import { liveQuery, type Table } from 'dexie';
import type { z } from 'zod';
import {
  buildBackup,
  planImport,
  resumeFilesToImport,
  type DataSnapshot,
} from '../../domain/backup';
import { base64ToBytes, bytesToBase64 } from '../../domain/base64';
import { mergeById } from '../../domain/merge';
import {
  applicationSchema,
  assessmentSchema,
  disciplineSchema,
  gapSchema,
  mistakeSchema,
  resumeSchema,
  settingsSchema,
  taskSchema,
  topicSchema,
  trackSchema,
} from '../../domain/schemas';
import {
  DEFAULT_SETTINGS,
  type Application,
  type Assessment,
  type BackupData,
  type BaseEntity,
  type Discipline,
  type EntityPatch,
  type Gap,
  type Mistake,
  type NewEntity,
  type Resume,
  type Settings,
  type Task,
  type Topic,
  type Track,
} from '../../domain/types';
import type {
  DataStore,
  EntityRepository,
  ImportMode,
  ResumeRepository,
  StoredFile,
  SettingsPatch,
  SettingsRepository,
  Unsubscribe,
} from '../types';
import { CareerDatabase, type ResumeFileRow, type SettingsRow } from './db';

export interface StoreOptions {
  now?: () => Date;
  newId?: () => string;
}

/** Remove chaves com `undefined` para o registro salvo ficar limpo. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

class DexieEntityRepository<T extends BaseEntity> implements EntityRepository<T> {
  constructor(
    protected readonly table: Table<T, string>,
    private readonly schema: z.ZodType<T>,
    protected readonly now: () => Date,
    protected readonly newId: () => string,
  ) {}

  protected validate(value: unknown): T {
    return compact(this.schema.parse(value));
  }

  async list(): Promise<T[]> {
    const all = await this.table.toArray();
    return all.filter((item) => !item.deletedAt);
  }

  async get(id: string): Promise<T | undefined> {
    const item = await this.table.get(id);
    return item && !item.deletedAt ? item : undefined;
  }

  async create(data: NewEntity<T>): Promise<T> {
    const stamp = this.now().toISOString();
    const item = this.validate({ ...data, id: this.newId(), createdAt: stamp, updatedAt: stamp });
    await this.table.add(item);
    return item;
  }

  async update(id: string, patch: EntityPatch<T>): Promise<T> {
    const current = await this.get(id);
    if (!current) throw new Error('Registro não encontrado.');
    const item = this.validate({
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: this.now().toISOString(),
    });
    await this.table.put(item);
    return item;
  }

  async remove(id: string): Promise<void> {
    const current = await this.table.get(id);
    if (!current || current.deletedAt) return;
    const stamp = this.now().toISOString();
    await this.table.put({ ...current, deletedAt: stamp, updatedAt: stamp });
  }

  watch(listener: (items: T[]) => void, onError?: (error: unknown) => void): Unsubscribe {
    const subscription = liveQuery(() => this.list()).subscribe({
      next: listener,
      error: onError ?? ((error) => console.error(error)),
    });
    return () => subscription.unsubscribe();
  }

  exportAll(): Promise<T[]> {
    return this.table.toArray();
  }

  async importAll(items: T[], mode: ImportMode): Promise<void> {
    const valid = items.map((item) => this.validate(item));
    await this.table.db.transaction('rw', this.table, async () => {
      const next = mode === 'replace' ? valid : mergeById(await this.table.toArray(), valid);
      await this.table.clear();
      await this.table.bulkPut(next);
    });
  }
}

class DexieResumeRepository extends DexieEntityRepository<Resume> implements ResumeRepository {
  constructor(
    table: Table<Resume, string>,
    private readonly files: Table<ResumeFileRow, string>,
    now: () => Date,
    newId: () => string,
  ) {
    super(table, resumeSchema, now, newId);
  }

  async createWithFile(data: NewEntity<Resume>, file: ArrayBuffer): Promise<Resume> {
    const stamp = this.now().toISOString();
    const resume = this.validate({
      ...data,
      size: file.byteLength,
      id: this.newId(),
      createdAt: stamp,
      updatedAt: stamp,
    });
    await this.table.db.transaction('rw', this.table, this.files, async () => {
      await this.table.add(resume);
      await this.files.put({ id: resume.id, data: file });
    });
    return resume;
  }

  async getFile(id: string): Promise<StoredFile | undefined> {
    const resume = await this.get(id);
    const row = await this.files.get(id);
    return resume && row ? { data: row.data, mimeType: resume.mimeType } : undefined;
  }

  override async remove(id: string): Promise<void> {
    await this.table.db.transaction('rw', this.table, this.files, async () => {
      await super.remove(id);
      // O arquivo é apagado de vez para liberar espaço; fica só a lápide do cadastro.
      await this.files.delete(id);
    });
  }
}

const EPOCH = new Date(0).toISOString();

class DexieSettingsRepository implements SettingsRepository {
  constructor(
    private readonly table: Table<SettingsRow, string>,
    private readonly now: () => Date,
  ) {}

  async get(): Promise<Settings> {
    const row = await this.table.get('app');
    if (!row) return { ...DEFAULT_SETTINGS, updatedAt: EPOCH };
    const { key: _key, ...settings } = row;
    return settings;
  }

  async update(patch: SettingsPatch): Promise<Settings> {
    return this.table.db.transaction('rw', this.table, async () => {
      const next = this.validate({
        ...(await this.get()),
        ...patch,
        updatedAt: this.now().toISOString(),
      });
      await this.save(next);
      return next;
    });
  }

  validate(value: unknown): Settings {
    return compact(settingsSchema.parse(value));
  }

  async save(settings: Settings): Promise<void> {
    await this.table.put({ ...settings, key: 'app' });
  }

  watch(listener: (settings: Settings) => void, onError?: (error: unknown) => void): Unsubscribe {
    const subscription = liveQuery(() => this.get()).subscribe({
      next: listener,
      error: onError ?? ((error) => console.error(error)),
    });
    return () => subscription.unsubscribe();
  }
}

export class DexieDataStore implements DataStore {
  readonly applications: DexieEntityRepository<Application>;
  readonly tasks: DexieEntityRepository<Task>;
  readonly resumes: DexieResumeRepository;
  readonly tracks: DexieEntityRepository<Track>;
  readonly topics: DexieEntityRepository<Topic>;
  readonly mistakes: DexieEntityRepository<Mistake>;
  readonly gaps: DexieEntityRepository<Gap>;
  readonly disciplines: DexieEntityRepository<Discipline>;
  readonly assessments: DexieEntityRepository<Assessment>;
  readonly settings: DexieSettingsRepository;

  constructor(
    private readonly db: CareerDatabase = new CareerDatabase(),
    options: StoreOptions = {},
  ) {
    const now = options.now ?? (() => new Date());
    const newId = options.newId ?? (() => crypto.randomUUID());
    this.applications = new DexieEntityRepository(db.applications, applicationSchema, now, newId);
    this.tasks = new DexieEntityRepository(db.tasks, taskSchema, now, newId);
    this.resumes = new DexieResumeRepository(db.resumes, db.resumeFiles, now, newId);
    this.tracks = new DexieEntityRepository(db.tracks, trackSchema, now, newId);
    this.topics = new DexieEntityRepository(db.topics, topicSchema, now, newId);
    this.mistakes = new DexieEntityRepository(db.mistakes, mistakeSchema, now, newId);
    this.gaps = new DexieEntityRepository(db.gaps, gapSchema, now, newId);
    this.disciplines = new DexieEntityRepository(db.disciplines, disciplineSchema, now, newId);
    this.assessments = new DexieEntityRepository(db.assessments, assessmentSchema, now, newId);
    this.settings = new DexieSettingsRepository(db.settings, now);
  }

  private async snapshot(): Promise<DataSnapshot> {
    return {
      applications: await this.applications.exportAll(),
      tasks: await this.tasks.exportAll(),
      resumes: await this.resumes.exportAll(),
      tracks: await this.tracks.exportAll(),
      topics: await this.topics.exportAll(),
      mistakes: await this.mistakes.exportAll(),
      gaps: await this.gaps.exportAll(),
      disciplines: await this.disciplines.exportAll(),
      assessments: await this.assessments.exportAll(),
      settings: await this.settings.get(),
    };
  }

  /** Tabelas de registros comuns (sem configurações e arquivos). */
  private get entityTables() {
    const { db } = this;
    return [
      db.applications,
      db.tasks,
      db.resumes,
      db.tracks,
      db.topics,
      db.mistakes,
      db.gaps,
      db.disciplines,
      db.assessments,
    ];
  }

  async exportBackup(now: Date): Promise<BackupData> {
    const { db } = this;
    return db.transaction('r', [...this.entityTables, db.settings, db.resumeFiles], async () => {
      const snapshot = await this.snapshot();
      const files = await db.resumeFiles.toArray();
      const active = new Set(snapshot.resumes.filter((r) => !r.deletedAt).map((r) => r.id));
      const resumeFiles = files
        .filter((f) => active.has(f.id))
        .map((f) => ({ id: f.id, dataBase64: bytesToBase64(new Uint8Array(f.data)) }));
      return buildBackup(snapshot, resumeFiles, now);
    });
  }

  async importBackup(data: BackupData, mode: ImportMode): Promise<void> {
    const { db } = this;
    // Decodifica os arquivos antes de abrir a transação (falha aqui não altera nada).
    const incomingFiles = new Map(
      data.resumeFiles.map((f) => [f.id, base64ToBytes(f.dataBase64).buffer as ArrayBuffer]),
    );
    const tables = [...this.entityTables, db.settings, db.resumeFiles];
    await db.transaction('rw', tables, async () => {
      const next = planImport(await this.snapshot(), data, mode);
      await db.applications.clear();
      await db.applications.bulkPut(
        next.applications.map((a) => compact(applicationSchema.parse(a))),
      );
      await db.tasks.clear();
      await db.tasks.bulkPut(next.tasks.map((t) => compact(taskSchema.parse(t))));
      await db.resumes.clear();
      await db.resumes.bulkPut(next.resumes.map((r) => compact(resumeSchema.parse(r))));
      await db.tracks.clear();
      await db.tracks.bulkPut(next.tracks.map((t) => compact(trackSchema.parse(t))));
      await db.topics.clear();
      await db.topics.bulkPut(next.topics.map((t) => compact(topicSchema.parse(t))));
      await db.mistakes.clear();
      await db.mistakes.bulkPut(next.mistakes.map((m) => compact(mistakeSchema.parse(m))));
      await db.gaps.clear();
      await db.gaps.bulkPut(next.gaps.map((g) => compact(gapSchema.parse(g))));
      await db.disciplines.clear();
      await db.disciplines.bulkPut(next.disciplines.map((d) => compact(disciplineSchema.parse(d))));
      await db.assessments.clear();
      await db.assessments.bulkPut(next.assessments.map((a) => compact(assessmentSchema.parse(a))));
      const fromBackup = resumeFilesToImport(next, data);
      if (mode === 'replace') await db.resumeFiles.clear();
      for (const resume of next.resumes) {
        if (resume.deletedAt) await db.resumeFiles.delete(resume.id);
      }
      for (const id of fromBackup) {
        const file = incomingFiles.get(id);
        if (file) await db.resumeFiles.put({ id, data: file });
      }
      await this.settings.save(this.settings.validate(next.settings));
    });
  }

  async removeDemoData(): Promise<void> {
    const { db } = this;
    await db.transaction('rw', [...this.entityTables, db.resumeFiles], async () => {
      await db.applications.filter((a) => a.isDemo === true).delete();
      await db.tasks.filter((t) => t.isDemo === true).delete();
      // Tópicos criados dentro de uma trilha de exemplo saem junto com ela.
      const demoTracks = new Set(await db.tracks.filter((t) => t.isDemo === true).primaryKeys());
      await db.tracks.bulkDelete([...demoTracks]);
      await db.topics.filter((t) => t.isDemo === true || demoTracks.has(t.trackId)).delete();
      await db.mistakes.filter((m) => m.isDemo === true).delete();
      await db.gaps.filter((g) => g.isDemo === true).delete();
      // Avaliações de uma disciplina de exemplo saem junto com ela.
      const demoDisciplines = new Set(
        await db.disciplines.filter((d) => d.isDemo === true).primaryKeys(),
      );
      await db.disciplines.bulkDelete([...demoDisciplines]);
      await db.assessments
        .filter((a) => a.isDemo === true || demoDisciplines.has(a.disciplineId))
        .delete();
      const demoResumes = await db.resumes.filter((r) => r.isDemo === true).primaryKeys();
      await db.resumes.bulkDelete(demoResumes);
      await db.resumeFiles.bulkDelete(demoResumes);
    });
  }
}
