import Dexie, { type Table } from 'dexie';
import type { Application, Settings, Task } from '../../domain/types';

export type SettingsRow = Settings & { key: 'app' };

export class CareerDatabase extends Dexie {
  applications!: Table<Application, string>;
  tasks!: Table<Task, string>;
  settings!: Table<SettingsRow, string>;

  constructor(name = 'painel-de-carreira') {
    super(name);
    this.version(1).stores({
      applications: 'id, status, updatedAt',
      tasks: 'id, status, dueDate, updatedAt',
      settings: 'key',
    });
  }
}
