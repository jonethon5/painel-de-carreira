import Dexie, { type Table } from 'dexie';
import type { Application, Resume, Settings, Task } from '../../domain/types';

export type SettingsRow = Settings & { key: 'app' };
export interface ResumeFileRow {
  id: string;
  data: ArrayBuffer;
}

export class CareerDatabase extends Dexie {
  applications!: Table<Application, string>;
  tasks!: Table<Task, string>;
  settings!: Table<SettingsRow, string>;
  resumes!: Table<Resume, string>;
  resumeFiles!: Table<ResumeFileRow, string>;

  constructor(name = 'painel-de-carreira') {
    super(name);
    this.version(1).stores({
      applications: 'id, status, updatedAt',
      tasks: 'id, status, dueDate, updatedAt',
      settings: 'key',
    });
    this.version(2).stores({
      resumes: 'id, updatedAt',
      resumeFiles: 'id',
    });
  }
}
