import type { ApiRepo } from '../domain/github';
import type {
  Application,
  Assessment,
  Discipline,
  Exercise,
  Gap,
  Mistake,
  Project,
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
    // O histórico começa no status pedido (uma "A aplicar" nunca esteve em Aplicada).
    statusHistory: [{ status: overrides.status ?? 'applied', at: '2026-12-01T12:00:00.000Z' }],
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

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: nextId(),
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
    name: 'api-de-estoque',
    status: 'active',
    stack: [],
    ...overrides,
  };
}

/** Repositório como a API do GitHub devolve. */
export function makeApiRepo(overrides: Partial<ApiRepo> = {}): ApiRepo {
  return {
    id: 101,
    full_name: 'fulano/api-de-estoque',
    html_url: 'https://github.com/fulano/api-de-estoque',
    description: 'API de estoque',
    language: 'TypeScript',
    topics: ['nodejs', 'postgresql'],
    stargazers_count: 2,
    homepage: '',
    fork: false,
    archived: false,
    private: false,
    pushed_at: '2026-12-20T10:00:00Z',
    created_at: '2026-10-01T10:00:00Z',
    ...overrides,
  };
}
