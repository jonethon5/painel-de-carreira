import { liveQuery, type Table } from 'dexie';
import type { z } from 'zod';
import {
  buildBackup,
  materialFilesToImport,
  planImport,
  resumeFilesToImport,
  type DataSnapshot,
} from '../../domain/backup';
import { base64ToBytes, bytesToBase64 } from '../../domain/base64';
import { migrateBackupExercises } from '../../domain/exerciseMigration';
import { migrateBackupTopicSources } from '../../domain/topicSources';
import { mergeById } from '../../domain/merge';
import { withReviewTasks } from '../../domain/review';
import {
  applicationSchema,
  assessmentSchema,
  disciplineSchema,
  exerciseSchema,
  gapSchema,
  materialSchema,
  mistakeSchema,
  resumeSchema,
  settingsSchema,
  taskSchema,
  termSchema,
  projectSchema,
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
  type Exercise,
  type Gap,
  type Material,
  type Mistake,
  type NewEntity,
  type Resume,
  type Settings,
  type Task,
  type Term,
  type Project,
  type Topic,
  type Track,
} from '../../domain/types';
import type {
  DataStore,
  EntityRepository,
  FileRepository,
  ImportMode,
  StoredFile,
  SettingsPatch,
  SettingsRepository,
  Unsubscribe,
} from '../types';
import { CareerDatabase, type FileRow, type SettingsRow } from './db';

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

/** Registros com arquivo (currículos e materiais): o cadastro numa tabela, os bytes em outra. */
class DexieFileRepository<T extends BaseEntity & { mimeType: string }>
  extends DexieEntityRepository<T>
  implements FileRepository<T>
{
  constructor(
    table: Table<T, string>,
    private readonly files: Table<FileRow, string>,
    schema: z.ZodType<T>,
    now: () => Date,
    newId: () => string,
  ) {
    super(table, schema, now, newId);
  }

  async createWithFile(data: NewEntity<T>, file: ArrayBuffer): Promise<T> {
    const stamp = this.now().toISOString();
    const item = this.validate({
      ...data,
      size: file.byteLength,
      id: this.newId(),
      createdAt: stamp,
      updatedAt: stamp,
    });
    await this.table.db.transaction('rw', this.table, this.files, async () => {
      await this.table.add(item);
      await this.files.put({ id: item.id, data: file });
    });
    return item;
  }

  async getFile(id: string): Promise<StoredFile | undefined> {
    const item = await this.get(id);
    const row = await this.files.get(id);
    return item && row ? { data: row.data, mimeType: item.mimeType } : undefined;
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
  readonly resumes: DexieFileRepository<Resume>;
  readonly tracks: DexieEntityRepository<Track>;
  readonly topics: DexieEntityRepository<Topic>;
  readonly exercises: DexieEntityRepository<Exercise>;
  readonly terms: DexieEntityRepository<Term>;
  readonly projects: DexieEntityRepository<Project>;
  readonly mistakes: DexieEntityRepository<Mistake>;
  readonly gaps: DexieEntityRepository<Gap>;
  readonly disciplines: DexieEntityRepository<Discipline>;
  readonly assessments: DexieEntityRepository<Assessment>;
  readonly materials: DexieFileRepository<Material>;
  readonly settings: DexieSettingsRepository;
  private readonly now: () => Date;
  private readonly newId: () => string;

  constructor(
    private readonly db: CareerDatabase = new CareerDatabase(),
    options: StoreOptions = {},
  ) {
    const now = options.now ?? (() => new Date());
    const newId = options.newId ?? (() => crypto.randomUUID());
    this.now = now;
    this.newId = newId;
    this.applications = new DexieEntityRepository(db.applications, applicationSchema, now, newId);
    this.tasks = new DexieEntityRepository(db.tasks, taskSchema, now, newId);
    this.resumes = new DexieFileRepository(db.resumes, db.resumeFiles, resumeSchema, now, newId);
    this.tracks = new DexieEntityRepository(db.tracks, trackSchema, now, newId);
    this.topics = new DexieEntityRepository(db.topics, topicSchema, now, newId);
    this.exercises = new DexieEntityRepository(db.exercises, exerciseSchema, now, newId);
    this.terms = new DexieEntityRepository(db.terms, termSchema, now, newId);
    this.projects = new DexieEntityRepository(db.projects, projectSchema, now, newId);
    this.mistakes = new DexieEntityRepository(db.mistakes, mistakeSchema, now, newId);
    this.gaps = new DexieEntityRepository(db.gaps, gapSchema, now, newId);
    this.disciplines = new DexieEntityRepository(db.disciplines, disciplineSchema, now, newId);
    this.assessments = new DexieEntityRepository(db.assessments, assessmentSchema, now, newId);
    this.materials = new DexieFileRepository(
      db.materials,
      db.materialFiles,
      materialSchema,
      now,
      newId,
    );
    this.settings = new DexieSettingsRepository(db.settings, now);
  }

  private async snapshot(): Promise<DataSnapshot> {
    return {
      applications: await this.applications.exportAll(),
      tasks: await this.tasks.exportAll(),
      resumes: await this.resumes.exportAll(),
      tracks: await this.tracks.exportAll(),
      topics: await this.topics.exportAll(),
      exercises: await this.exercises.exportAll(),
      terms: await this.terms.exportAll(),
      projects: await this.projects.exportAll(),
      mistakes: await this.mistakes.exportAll(),
      gaps: await this.gaps.exportAll(),
      disciplines: await this.disciplines.exportAll(),
      assessments: await this.assessments.exportAll(),
      materials: await this.materials.exportAll(),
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
      db.exercises,
      db.terms,
      db.projects,
      db.mistakes,
      db.gaps,
      db.disciplines,
      db.assessments,
      db.materials,
    ];
  }

  async exportBackup(now: Date): Promise<BackupData> {
    const { db } = this;
    const tables = [...this.entityTables, db.settings, db.resumeFiles, db.materialFiles];
    return db.transaction('r', tables, async () => {
      const snapshot = await this.snapshot();
      const encode = async (table: Table<FileRow, string>, owners: BaseEntity[]) => {
        const active = new Set(owners.filter((o) => !o.deletedAt).map((o) => o.id));
        return (await table.toArray())
          .filter((f) => active.has(f.id))
          .map((f) => ({ id: f.id, dataBase64: bytesToBase64(new Uint8Array(f.data)) }));
      };
      const resumeFiles = await encode(db.resumeFiles, snapshot.resumes);
      const materialFiles = await encode(db.materialFiles, snapshot.materials);
      return buildBackup(snapshot, resumeFiles, now, materialFiles);
    });
  }

  async importBackup(raw: BackupData, mode: ImportMode): Promise<void> {
    const { db } = this;
    // Backups antigos guardam os exercícios dentro dos tópicos e a "Resposta do Claude" à parte.
    const data = migrateBackupTopicSources(migrateBackupExercises(raw));
    // Decodifica os arquivos antes de abrir a transação (falha aqui não altera nada).
    const decode = (files: { id: string; dataBase64: string }[]) =>
      new Map(files.map((f) => [f.id, base64ToBytes(f.dataBase64).buffer as ArrayBuffer]));
    const incomingFiles = decode(data.resumeFiles);
    const incomingMaterialFiles = decode(data.materialFiles);
    const tables = [...this.entityTables, db.settings, db.resumeFiles, db.materialFiles];
    await db.transaction('rw', tables, async () => {
      const next = planImport(await this.snapshot(), data, mode);
      // Tópicos com revisão marcada ganham a tarefa "Revisar: <tópico>" (backups antigos não têm).
      next.tasks = withReviewTasks(next, this.now(), this.newId);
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
      await db.exercises.clear();
      await db.exercises.bulkPut(next.exercises.map((e) => compact(exerciseSchema.parse(e))));
      await db.terms.clear();
      await db.terms.bulkPut(next.terms.map((t) => compact(termSchema.parse(t))));
      await db.projects.clear();
      await db.projects.bulkPut(next.projects.map((p) => compact(projectSchema.parse(p))));
      await db.mistakes.clear();
      await db.mistakes.bulkPut(next.mistakes.map((m) => compact(mistakeSchema.parse(m))));
      await db.gaps.clear();
      await db.gaps.bulkPut(next.gaps.map((g) => compact(gapSchema.parse(g))));
      await db.disciplines.clear();
      await db.disciplines.bulkPut(next.disciplines.map((d) => compact(disciplineSchema.parse(d))));
      await db.assessments.clear();
      await db.assessments.bulkPut(next.assessments.map((a) => compact(assessmentSchema.parse(a))));
      await db.materials.clear();
      await db.materials.bulkPut(next.materials.map((m) => compact(materialSchema.parse(m))));
      const fromBackup = resumeFilesToImport(next, data);
      if (mode === 'replace') await db.resumeFiles.clear();
      for (const resume of next.resumes) {
        if (resume.deletedAt) await db.resumeFiles.delete(resume.id);
      }
      for (const id of fromBackup) {
        const file = incomingFiles.get(id);
        if (file) await db.resumeFiles.put({ id, data: file });
      }
      const materialsFromBackup = materialFilesToImport(next, data);
      if (mode === 'replace') await db.materialFiles.clear();
      for (const material of next.materials) {
        if (material.deletedAt) await db.materialFiles.delete(material.id);
      }
      for (const id of materialsFromBackup) {
        const file = incomingMaterialFiles.get(id);
        if (file) await db.materialFiles.put({ id, data: file });
      }
      await this.settings.save(this.settings.validate(next.settings));
    });
  }

  async removeDemoData(): Promise<void> {
    const { db } = this;
    const tables = [...this.entityTables, db.resumeFiles, db.materialFiles];
    await db.transaction('rw', tables, async () => {
      await db.applications.filter((a) => a.isDemo === true).delete();
      await db.tasks.filter((t) => t.isDemo === true).delete();
      // Tópicos criados dentro de uma trilha de exemplo saem junto com ela.
      const demoTracks = new Set(await db.tracks.filter((t) => t.isDemo === true).primaryKeys());
      await db.tracks.bulkDelete([...demoTracks]);
      await db.topics.filter((t) => t.isDemo === true || demoTracks.has(t.trackId)).delete();
      await db.exercises.filter((e) => e.isDemo === true || demoTracks.has(e.trackId)).delete();
      const demoMaterials = await db.materials
        .filter((m) => m.isDemo === true || demoTracks.has(m.trackId))
        .primaryKeys();
      await db.materials.bulkDelete(demoMaterials);
      await db.materialFiles.bulkDelete(demoMaterials);
      await db.terms.filter((t) => t.isDemo === true).delete();
      // Termos seus numa trilha de exemplo ficam, como gerais.
      const stamp = this.now().toISOString();
      await db.terms
        .filter((t) => t.trackId !== undefined && demoTracks.has(t.trackId))
        .modify((t) => {
          delete t.trackId;
          t.updatedAt = stamp;
        });
      await db.projects.filter((p) => p.isDemo === true).delete();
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
