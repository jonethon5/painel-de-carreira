import Dexie, { type Table } from 'dexie';
import { withProcessLists } from '../../domain/applications';
import type {
  Application,
  Assessment,
  Discipline,
  Gap,
  Material,
  Mistake,
  Resume,
  Settings,
  Task,
  Topic,
  Track,
} from '../../domain/types';

export type SettingsRow = Settings & { key: 'app' };
/** Bytes de um arquivo guardado (currículo ou material), pelo id do cadastro. */
export interface FileRow {
  id: string;
  data: ArrayBuffer;
}

export class CareerDatabase extends Dexie {
  applications!: Table<Application, string>;
  tasks!: Table<Task, string>;
  settings!: Table<SettingsRow, string>;
  resumes!: Table<Resume, string>;
  resumeFiles!: Table<FileRow, string>;
  tracks!: Table<Track, string>;
  topics!: Table<Topic, string>;
  mistakes!: Table<Mistake, string>;
  gaps!: Table<Gap, string>;
  disciplines!: Table<Discipline, string>;
  assessments!: Table<Assessment, string>;
  materials!: Table<Material, string>;
  materialFiles!: Table<FileRow, string>;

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
    this.version(3).stores({
      tracks: 'id, updatedAt',
      topics: 'id, trackId, reviewDue, updatedAt',
      mistakes: 'id, trackId, topicId, updatedAt',
      gaps: 'id, updatedAt',
    });
    this.version(4).stores({
      disciplines: 'id, status, updatedAt',
      assessments: 'id, disciplineId, closesDate, updatedAt',
    });
    this.version(5).stores({
      materials: 'id, trackId, topicId, updatedAt',
      materialFiles: 'id',
    });
    // Contatos e fases do processo: candidaturas antigas ganham listas vazias.
    this.version(6)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('applications')
          .toCollection()
          .modify((app: Record<string, unknown>) => {
            Object.assign(app, withProcessLists(app));
          }),
      );
  }
}
