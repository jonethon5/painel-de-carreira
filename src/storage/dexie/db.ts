import Dexie, { type Table } from 'dexie';
import { withProcessLists } from '../../domain/applications';
import { migrateTopicExercises } from '../../domain/exerciseMigration';
import { withReviewTasks } from '../../domain/review';
import { migrateTopicReference } from '../../domain/topicSources';
import type {
  Application,
  Assessment,
  Discipline,
  Exercise,
  Gap,
  Material,
  Mistake,
  Project,
  Resume,
  Settings,
  Task,
  Term,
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
  exercises!: Table<Exercise, string>;
  terms!: Table<Term, string>;
  projects!: Table<Project, string>;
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
    // Exercícios saem de dentro dos tópicos e viram uma lista da trilha (mesmos ids).
    this.version(7)
      .stores({ exercises: 'id, trackId, updatedAt' })
      .upgrade(async (tx) => {
        const topics = (await tx.table('topics').toArray()) as Topic[];
        const existing = (await tx.table('exercises').toArray()) as Exercise[];
        const { created, topics: changed } = migrateTopicExercises(topics, existing);
        await tx.table('exercises').bulkAdd(created);
        await tx.table('topics').bulkPut(changed);
      });
    // Revisão estilo Anki: cada tópico com revisão marcada ganha a tarefa "Revisar: <tópico>".
    this.version(8)
      .stores({})
      .upgrade(async (tx) => {
        const tasks = (await tx.table('tasks').toArray()) as Task[];
        const next = withReviewTasks(
          {
            topics: (await tx.table('topics').toArray()) as Topic[],
            tasks,
            tracks: (await tx.table('tracks').toArray()) as Track[],
          },
          new Date(),
          () => crypto.randomUUID(),
        );
        const before = new Set(tasks);
        await tx.table('tasks').bulkPut(next.filter((task) => !before.has(task)));
      });
    // Glossário de termos: tabela nova, nada muda nos dados que já existem.
    this.version(9).stores({ terms: 'id, updatedAt' });
    // Página do tópico em duas partes: a "Resposta do Claude" vira uma fonte em "Onde estudei".
    this.version(10)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('topics')
          .toCollection()
          .modify((topic: Topic) => {
            const next = migrateTopicReference(topic);
            if (next === topic) return;
            delete topic.reference;
            topic.links = next.links;
          }),
      );
    // Projetos (ligados ao GitHub): tabela nova, nada muda nos dados que já existem.
    this.version(11).stores({ projects: 'id, updatedAt' });
  }
}
