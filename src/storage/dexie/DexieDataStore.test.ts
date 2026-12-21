import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newTopic } from '../../domain/learning';
import { buildDemoPlan } from '../../domain/demo';
import { loadDemoData } from '../demo';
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
    // Espera a primeira resposta em vez de um tempo fixo (abrir o banco varia).
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(seen[0]).toBe(0);
    await store.tasks.create(taskData);
    await vi.waitFor(() => expect(seen.at(-1)).toBe(1));
    stop();
  });

  it('remove apenas os dados de demonstração', async () => {
    await store.tasks.create({ ...taskData, isDemo: true });
    await store.tasks.create(taskData);
    await store.removeDemoData();
    expect(await store.tasks.list()).toHaveLength(1);
  });
});

describe('DexieDataStore: currículos e backup', () => {
  it('guarda o arquivo, exporta no backup e restaura em outro aparelho', async () => {
    const store = createStore();
    const file = new Uint8Array([37, 80, 68, 70]).buffer;
    const resume = await store.resumes.createWithFile(
      { name: 'CV Node', fileName: 'cv.pdf', mimeType: 'application/pdf', size: 1 },
      file,
    );
    expect(resume.size).toBe(4);
    expect(new Uint8Array((await store.resumes.getFile(resume.id))!.data)).toEqual(
      new Uint8Array(file),
    );

    const backup = await store.exportBackup(new Date());
    expect(backup.resumeFiles).toHaveLength(1);

    const other = createStore();
    await other.importBackup(JSON.parse(JSON.stringify(backup)), 'replace');
    const restored = await other.resumes.getFile(resume.id);
    expect(new Uint8Array(restored!.data)).toEqual(new Uint8Array(file));
  });

  it('excluir o currículo apaga o arquivo', async () => {
    const store = createStore();
    const resume = await store.resumes.createWithFile(
      { name: 'CV', fileName: 'cv.txt', mimeType: 'text/plain', size: 1 },
      new Uint8Array([1]).buffer,
    );
    await store.resumes.remove(resume.id);
    expect(await store.resumes.getFile(resume.id)).toBeUndefined();
    const backup = await store.exportBackup(new Date());
    expect(backup.resumeFiles).toHaveLength(0);
  });

  it('leva trilhas, tópicos, erros e lacunas no backup', async () => {
    const store = createStore();
    const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const topic = await store.topics.create(newTopic(track.id, 'for-each', 0));
    await store.mistakes.create({
      title: 'char + char soma números',
      date: '2026-12-19',
      trackId: track.id,
      topicId: topic.id,
    });
    await store.gaps.create({ title: 'Event loop' });

    const backup = await store.exportBackup(new Date());
    const other = createStore();
    await other.importBackup(JSON.parse(JSON.stringify(backup)), 'replace');
    expect((await other.topics.list()).map((t) => t.title)).toEqual(['for-each']);
    expect(await other.tracks.list()).toHaveLength(1);
    expect((await other.mistakes.list())[0]?.topicId).toBe(topic.id);
    expect(await other.gaps.list()).toHaveLength(1);
  });

  it('leva disciplinas, avaliações e o curso no backup', async () => {
    const store = createStore();
    await store.settings.update({ college: { course: 'ADS', phase: 'Fase II' } });
    const discipline = await store.disciplines.create({ name: 'Web', status: 'in_progress' });
    await store.assessments.create({
      disciplineId: discipline.id,
      kind: 'exam',
      type: 'objective',
      title: 'Prova Objetiva',
      call: 'regular',
      weight: 30,
      closesDate: '2027-01-18',
      closesTime: '22:00',
    });

    const backup = await store.exportBackup(new Date());
    const other = createStore();
    await other.importBackup(JSON.parse(JSON.stringify(backup)), 'replace');
    expect((await other.disciplines.list()).map((d) => d.name)).toEqual(['Web']);
    expect((await other.assessments.list())[0]).toMatchObject({
      disciplineId: discipline.id,
      closesTime: '22:00',
    });
    expect((await other.settings.get()).college).toEqual({ course: 'ADS', phase: 'Fase II' });
  });

  it('importação substituir troca tudo de uma vez', async () => {
    const store = createStore();
    await store.tasks.create(taskData);
    const empty = await createStore().exportBackup(new Date());
    await store.importBackup(empty, 'replace');
    expect(await store.tasks.list()).toHaveLength(0);
  });
});

describe('dados de exemplo', () => {
  it('carrega tudo ligado e remove sem tocar nos dados do usuário', async () => {
    const store = createStore();
    const mine = await store.tasks.create(taskData);
    await loadDemoData(store, buildDemoPlan('2026-12-19', new Date('2026-12-19T12:00:00Z')));

    const topics = await store.topics.list();
    const tracks = await store.tracks.list();
    expect(tracks.length).toBeGreaterThan(0);
    expect(topics.every((t) => tracks.some((tr) => tr.id === t.trackId))).toBe(true);
    const linked = (await store.tasks.list()).filter((t) => t.topicId);
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.every((t) => topics.some((tp) => tp.id === t.topicId))).toBe(true);
    expect(await store.applications.list()).not.toHaveLength(0);
    const disciplines = await store.disciplines.list();
    const assessments = await store.assessments.list();
    expect(assessments.length).toBeGreaterThan(0);
    expect(assessments.every((a) => disciplines.some((d) => d.id === a.disciplineId))).toBe(true);

    // Um tópico do usuário criado dentro de uma trilha de exemplo sai junto com ela.
    await store.topics.create(newTopic(tracks[0]!.id, 'Meu tópico', 99));
    await store.removeDemoData();
    expect((await store.tasks.list()).map((t) => t.id)).toEqual([mine.id]);
    expect(await store.topics.list()).toHaveLength(0);
    expect(await store.tracks.list()).toHaveLength(0);
    expect(await store.applications.list()).toHaveLength(0);
    expect(await store.mistakes.list()).toHaveLength(0);
    expect(await store.gaps.list()).toHaveLength(0);
    expect(await store.disciplines.list()).toHaveLength(0);
    expect(await store.assessments.list()).toHaveLength(0);
  });
});

describe('DexieDataStore: materiais em PDF', () => {
  const pdf = () => new Uint8Array([37, 80, 68, 70, 45]).buffer;

  it('guarda o PDF, leva no backup e mescla em outro aparelho', async () => {
    const store = createStore();
    const track = await store.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const material = await store.materials.createWithFile(
      {
        trackId: track.id,
        name: 'Streams',
        fileName: 'streams.pdf',
        mimeType: 'application/pdf',
        size: 1,
      },
      pdf(),
    );
    expect(material.size).toBe(5);

    const backup = await store.exportBackup(new Date());
    expect(backup.materials).toHaveLength(1);
    expect(backup.materialFiles).toHaveLength(1);

    const other = createStore();
    await other.importBackup(JSON.parse(JSON.stringify(backup)), 'merge');
    const restored = await other.materials.getFile(material.id);
    expect(new Uint8Array(restored!.data)).toEqual(new Uint8Array(pdf()));
  });

  it('excluir o material apaga o arquivo e ele sai do backup', async () => {
    const store = createStore();
    const material = await store.materials.createWithFile(
      { trackId: 't', name: 'A', fileName: 'a.pdf', mimeType: 'application/pdf', size: 1 },
      pdf(),
    );
    await store.materials.remove(material.id);
    expect(await store.materials.getFile(material.id)).toBeUndefined();
    expect((await store.exportBackup(new Date())).materialFiles).toHaveLength(0);
  });

  it('remover os dados de exemplo leva os materiais das trilhas de exemplo', async () => {
    const store = createStore();
    const demo = await store.tracks.create({ name: 'Demo', color: 'blue', order: 0, isDemo: true });
    const mine = await store.tracks.create({ name: 'Minha', color: 'blue', order: 1 });
    const base = { name: 'X', fileName: 'x.pdf', mimeType: 'application/pdf' as const, size: 1 };
    const inDemo = await store.materials.createWithFile({ ...base, trackId: demo.id }, pdf());
    const inMine = await store.materials.createWithFile({ ...base, trackId: mine.id }, pdf());
    await store.removeDemoData();
    expect((await store.materials.list()).map((m) => m.id)).toEqual([inMine.id]);
    expect(await store.materials.getFile(inDemo.id)).toBeUndefined();
  });
});

describe('migração do banco para a versão 6', () => {
  it('candidaturas antigas ganham contatos e fases vazios, sem perder nada', async () => {
    const name = `test-v5-${Math.random()}`;
    // Banco como estava antes: versão 5, candidatura sem contatos nem fases.
    const old = new Dexie(name);
    old.version(5).stores({
      applications: 'id, status, updatedAt',
      tasks: 'id, status, dueDate, updatedAt',
      settings: 'key',
      resumes: 'id, updatedAt',
      resumeFiles: 'id',
      tracks: 'id, updatedAt',
      topics: 'id, trackId, reviewDue, updatedAt',
      mistakes: 'id, trackId, topicId, updatedAt',
      gaps: 'id, updatedAt',
      disciplines: 'id, status, updatedAt',
      assessments: 'id, disciplineId, closesDate, updatedAt',
      materials: 'id, trackId, topicId, updatedAt',
      materialFiles: 'id',
    });
    await old.open();
    const legacy = {
      id: 'app-antiga',
      createdAt: '2026-11-01T12:00:00.000Z',
      updatedAt: '2026-11-02T12:00:00.000Z',
      company: 'Acme',
      role: 'Estágio Back-end',
      source: 'gupy',
      type: 'internship',
      workModel: 'remote',
      status: 'interview',
      appliedDate: '2026-11-01',
      notes: 'Entrevista marcada.',
      statusHistory: [{ status: 'applied', at: '2026-11-01T12:00:00.000Z' }],
    };
    await old.table('applications').put(legacy);
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name), {
      now: () => clock,
      newId: () => `id-${++idSeq}`,
    });
    const [app] = await store.applications.list();
    expect(app).toEqual({ ...legacy, contacts: [], phases: [] });

    // Continua editável: dá para salvar uma fase nela.
    const saved = await store.applications.update('app-antiga', {
      phases: [{ id: 'f1', name: 'Entrevista com RH', status: 'scheduled' }],
    });
    expect(saved.phases).toHaveLength(1);
    expect(saved.notes).toBe('Entrevista marcada.');
  });
});
