import { liveQuery, type Table } from 'dexie';
import type { z } from 'zod';
import { buildBackup, planImport, type DataSnapshot } from '../../domain/backup';
import { mergeById } from '../../domain/merge';
import { applicationSchema, settingsSchema, taskSchema } from '../../domain/schemas';
import {
  DEFAULT_SETTINGS,
  type Application,
  type BackupData,
  type BaseEntity,
  type EntityPatch,
  type NewEntity,
  type Settings,
  type Task,
} from '../../domain/types';
import type {
  DataStore,
  EntityRepository,
  ImportMode,
  SettingsPatch,
  SettingsRepository,
  Unsubscribe,
} from '../types';
import { CareerDatabase, type SettingsRow } from './db';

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
    private readonly table: Table<T, string>,
    private readonly schema: z.ZodType<T>,
    private readonly now: () => Date,
    private readonly newId: () => string,
  ) {}

  private validate(value: unknown): T {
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
  readonly settings: DexieSettingsRepository;

  constructor(
    private readonly db: CareerDatabase = new CareerDatabase(),
    options: StoreOptions = {},
  ) {
    const now = options.now ?? (() => new Date());
    const newId = options.newId ?? (() => crypto.randomUUID());
    this.applications = new DexieEntityRepository(db.applications, applicationSchema, now, newId);
    this.tasks = new DexieEntityRepository(db.tasks, taskSchema, now, newId);
    this.settings = new DexieSettingsRepository(db.settings, now);
  }

  private async snapshot(): Promise<DataSnapshot> {
    return {
      applications: await this.applications.exportAll(),
      tasks: await this.tasks.exportAll(),
      settings: await this.settings.get(),
    };
  }

  async exportBackup(now: Date): Promise<BackupData> {
    return this.db.transaction(
      'r',
      this.db.applications,
      this.db.tasks,
      this.db.settings,
      async () => buildBackup(await this.snapshot(), now),
    );
  }

  async importBackup(data: BackupData, mode: ImportMode): Promise<void> {
    const { db } = this;
    await db.transaction('rw', db.applications, db.tasks, db.settings, async () => {
      const next = planImport(await this.snapshot(), data, mode);
      await db.applications.clear();
      await db.applications.bulkPut(
        next.applications.map((a) => compact(applicationSchema.parse(a))),
      );
      await db.tasks.clear();
      await db.tasks.bulkPut(next.tasks.map((t) => compact(taskSchema.parse(t))));
      await this.settings.save(this.settings.validate(next.settings));
    });
  }

  async removeDemoData(): Promise<void> {
    const { db } = this;
    await db.transaction('rw', db.applications, db.tasks, async () => {
      await db.applications.filter((a) => a.isDemo === true).delete();
      await db.tasks.filter((t) => t.isDemo === true).delete();
    });
  }
}
