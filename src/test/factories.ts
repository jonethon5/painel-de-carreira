import type { Application, Task } from '../domain/types';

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
