import { beforeEach, describe, expect, it } from 'vitest';
import type { NewEntity, Task } from '../../domain/types';
import { makeTask } from '../../test/factories';
import { CareerDatabase } from './db';
import { DexieDataStore } from './DexieDataStore';

let clock = new Date('2026-12-19T13:00:00.000Z');
let idSeq = 0;

function createStore() {
  const db = new CareerDatabase(`test-${Math.random()}`);
  return new DexieDataStore(db, { now: () => clock, newId: () => `id-${++idSeq}` });
}

const taskData: NewEntity<Task> = {
  title: 'Estudar Streams',
  category: 'study',
  status: 'todo',
  tags: ['java'],
  recurrence: 'none',
};

describe('DexieDataStore', () => {
  let store: DexieDataStore;
  beforeEach(() => {
    clock = new Date('2026-12-19T13:00:00.000Z');
    store = createStore();
  });

  it('cria com id e datas, e lista', async () => {
    const task = await store.tasks.create(taskData);
    expect(task.id).toMatch(/^id-/);
    expect(task.createdAt).toBe(clock.toISOString());
    expect(await store.tasks.list()).toEqual([task]);
  });

  it('valida os dados com Zod antes de salvar', async () => {
    await expect(store.tasks.create({ ...taskData, title: '  ' })).rejects.toThrow();
    expect(await store.tasks.list()).toEqual([]);
  });

  it('atualiza, mantém createdAt e remove campos limpos', async () => {
    const task = await store.tasks.create({ ...taskData, description: 'x' });
    clock = new Date('2026-12-19T14:00:00.000Z');
    const updated = await store.tasks.update(task.id, { title: 'Novo', description: undefined });
    expect(updated.title).toBe('Novo');
    expect(updated.createdAt).toBe(task.createdAt);
    expect(updated.updatedAt).toBe(clock.toISOString());
    expect('description' in updated).toBe(false);
  });

  it('remover esconde da lista mas mantém a lápide no export', async () => {
    const task = await store.tasks.create(taskData);
    await store.tasks.remove(task.id);
    expect(await store.tasks.list()).toEqual([]);
    expect(await store.tasks.get(task.id)).toBeUndefined();
    const all = await store.tasks.exportAll();
    expect(all[0]?.deletedAt).toBe(clock.toISOString());
  });

  it('configurações começam com o padrão e podem ser alteradas', async () => {
    expect((await store.settings.get()).dailyGoal).toBe(10);
    await store.settings.update({ dailyGoal: 5 });
    expect((await store.settings.get()).dailyGoal).toBe(5);
    await expect(store.settings.update({ dailyGoal: 0 })).rejects.toThrow();
  });

  it('importAll mescla por id no repositório', async () => {
    const existing = await store.tasks.create(taskData);
    await store.tasks.importAll(
      [
        { ...existing, title: 'Mais novo', updatedAt: '2026-12-20T00:00:00.000Z' },
        makeTask({ id: 'novo' }),
      ],
      'merge',
    );
    const list = await store.tasks.list();
    expect(list).toHaveLength(2);
    expect(list.find((t) => t.id === existing.id)?.title).toBe('Mais novo');
  });

  it('watch avisa a lista atual e as mudanças', async () => {
    const seen: number[] = [];
    const stop = store.tasks.watch((items) => seen.push(items.length));
    await new Promise((r) => setTimeout(r, 20));
    await store.tasks.create(taskData);
    await new Promise((r) => setTimeout(r, 50));
    stop();
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
  });

  it('remove apenas os dados de demonstração', async () => {
    await store.tasks.create({ ...taskData, isDemo: true });
    await store.tasks.create(taskData);
    await store.removeDemoData();
    expect(await store.tasks.list()).toHaveLength(1);
  });
});
