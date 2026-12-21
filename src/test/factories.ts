import type {
  Application,
  Assessment,
  Discipline,
  Exercise,
  Gap,
  Mistake,
  Task,
  Term,
  Topic,
} from '../domain/types';

let counter = 0;
const nextId = () => `id-${++counter}`;

export function makeApplication(overrides: Partial<Application> = {}): Application {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    company: 'Empresa',
    role: 'Dev Júnior',
    source: 'linkedin',
    type: 'junior',
    workModel: 'remote',
    status: 'applied',
    appliedDate: '2026-12-01',
    statusHistory: [{ status: 'applied', at: '2026-12-01T12:00:00.000Z' }],
    contacts: [],
    phases: [],
    ...overrides,
  };
}

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    title: 'Estudar Java',
    category: 'study',
    status: 'todo',
    tags: [],
    recurrence: 'none',
    ...overrides,
  };
}

/** Data local (fuso de São Paulo nos testes). */
export function at(localDateTime: string): Date {
  return new Date(localDateTime);
}

export function makeTopic(overrides: Partial<Topic> = {}): Topic {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    trackId: 'java',
    title: 'for-each',
    order: 0,
    status: 'not_started',
    solvedAlone: false,
    explainedAlone: false,
    links: [],
    questions: [],
    reviewStep: 0,
    ...overrides,
  };
}

export function makeMistake(overrides: Partial<Mistake> = {}): Mistake {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    title: 'Erro',
    date: '2026-12-01',
    ...overrides,
  };
}

export function makeGap(overrides: Partial<Gap> = {}): Gap {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    title: 'Lacuna',
    ...overrides,
  };
}

export function makeDiscipline(overrides: Partial<Discipline> = {}): Discipline {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    name: 'Algoritmos',
    status: 'in_progress',
    ...overrides,
  };
}

export function makeAssessment(overrides: Partial<Assessment> = {}): Assessment {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    disciplineId: 'disc-1',
    kind: 'exam',
    type: 'objective',
    title: 'Prova Objetiva',
    call: 'regular',
    ...overrides,
  };
}

export function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    trackId: 'java',
    number: 1,
    title: 'Soma de pares',
    difficulty: 'easy',
    topicIds: [],
    ...overrides,
  };
}

export function makeTerm(overrides: Partial<Term> = {}): Term {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    name: 'Idempotência',
    relatedTermIds: [],
    topicIds: [],
    exerciseIds: [],
    links: [],
    reviewStep: 0,
    ...overrides,
  };
}
