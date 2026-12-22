import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newTopic } from '../../domain/learning';
import { newTerm } from '../../domain/terms';
import { parseBackup } from '../../domain/backup';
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
    const exercises = await store.exercises.list();
    expect(exercises.length).toBeGreaterThan(0);
    expect(
      exercises.every((e) => e.topicIds.every((id) => topics.some((tp) => tp.id === id))),
    ).toBe(true);
    const linked = (await store.tasks.list()).filter((t) => t.topicId);
    expect(linked.length).toBeGreaterThan(0);
    expect(linked.every((t) => topics.some((tp) => tp.id === t.topicId))).toBe(true);
    expect(await store.applications.list()).not.toHaveLength(0);
    const disciplines = await store.disciplines.list();
    const assessments = await store.assessments.list();
    expect(assessments.length).toBeGreaterThan(0);
    expect(assessments.every((a) => disciplines.some((d) => d.id === a.disciplineId))).toBe(true);
    const terms = await store.terms.list();
    expect(terms.length).toBeGreaterThan(0);
    expect(terms.flatMap((t) => t.topicIds).every((id) => topics.some((tp) => tp.id === id))).toBe(
      true,
    );
    expect(
      terms.flatMap((t) => t.relatedTermIds).every((id) => terms.some((other) => other.id === id)),
    ).toBe(true);
    expect(terms.some((t) => tracks.some((tr) => tr.id === t.trackId))).toBe(true);
    const demoProjects = await store.projects.list();
    expect(demoProjects.length).toBeGreaterThan(0);
    expect(demoProjects.some((p) => Object.keys(p.github?.commitDays ?? {}).length > 0)).toBe(true);
    const myProject = await store.projects.create({
      name: 'Meu projeto',
      status: 'idea',
      stack: [],
    });
    // Termo do usuário numa trilha de exemplo: fica, como geral.
    const myTerm = await store.terms.create(newTerm('Meu termo', { trackId: tracks[0]!.id }));

    // Um tópico do usuário criado dentro de uma trilha de exemplo sai junto com ela.
    await store.topics.create(newTopic(tracks[0]!.id, 'Meu tópico', 99));
    await store.removeDemoData();
    expect((await store.tasks.list()).map((t) => t.id)).toEqual([mine.id]);
    expect(await store.topics.list()).toHaveLength(0);
    expect(await store.exercises.list()).toHaveLength(0);
    expect(await store.tracks.list()).toHaveLength(0);
    expect(await store.applications.list()).toHaveLength(0);
    expect(await store.mistakes.list()).toHaveLength(0);
    expect(await store.gaps.list()).toHaveLength(0);
    expect(await store.disciplines.list()).toHaveLength(0);
    expect(await store.assessments.list()).toHaveLength(0);
    expect((await store.terms.list()).map((t) => t.id)).toEqual([myTerm.id]);
    expect((await store.terms.get(myTerm.id))?.trackId).toBeUndefined();
    expect((await store.projects.list()).map((p) => p.id)).toEqual([myProject.id]);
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

const V6_STORES = {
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
};

const stamp = '2026-12-05T12:00:00.000Z';

/** Tópico como era gravado antes da versão 7, com os exercícios dentro. */
function oldTopic(id: string, order: number, fields: Record<string, unknown> = {}) {
  return {
    id,
    createdAt: stamp,
    updatedAt: stamp,
    trackId: 'java',
    title: `Tópico ${id}`,
    order,
    status: 'practicing',
    solvedAlone: false,
    explainedAlone: false,
    links: [],
    questions: [],
    reviewStep: 0,
    ...fields,
  };
}

const oldExercise = (id: string, title: string, fields: Record<string, unknown> = {}) => ({
  id,
  title,
  difficulty: 'easy',
  statement: `Enunciado de ${title}`,
  attempt: 'código',
  solvedAlone: false,
  createdAt: stamp,
  updatedAt: stamp,
  ...fields,
});

describe('migração do banco para a versão 7', () => {
  it('exercícios saem dos tópicos para a lista da trilha, sem perder nem duplicar', async () => {
    const name = `test-v6-${Math.random()}`;
    const old = new Dexie(name);
    old.version(6).stores(V6_STORES);
    await old.open();
    await old.table('tracks').put({
      id: 'java',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Java',
      color: 'orange',
      order: 0,
    });
    await old.table('topics').bulkPut([
      oldTopic('t1', 0, {
        status: 'mastered',
        masteredAt: stamp,
        explanation: 'Explicado',
        explainedAlone: true,
        exercises: [
          oldExercise('e1', 'Desafio 01: Soma', { solvedAlone: true, notes: 'anotação' }),
          oldExercise('e2', 'Desafio 02: Média', { solvedWithHelp: true }),
        ],
      }),
      oldTopic('t2', 1, { exercises: [oldExercise('e3', 'Desafio 03: Vogais')] }),
      oldTopic('t3', 2, { exercise: 'Somar pares', attempt: 'for', solvedAlone: true }),
      oldTopic('t4', 3, { deletedAt: stamp, exercises: [oldExercise('e9', 'Apagado')] }),
    ]);
    await old.table('mistakes').put({
      id: 'm1',
      createdAt: stamp,
      updatedAt: stamp,
      title: 'Esqueci o break',
      date: '2026-12-05',
      trackId: 'java',
      topicId: 't2',
    });
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name), {
      now: () => clock,
      newId: () => `id-${++idSeq}`,
    });
    const exercises = (await store.exercises.list()).sort((a, b) => a.number - b.number);
    expect(exercises.map((e) => [e.id, e.number, e.title, e.topicIds])).toEqual([
      ['e1', 1, 'Soma', ['t1']],
      ['e2', 2, 'Média', ['t1']],
      ['e3', 3, 'Vogais', ['t2']],
      ['t3-1', 4, 'Somar pares', ['t3']],
    ]);
    expect(exercises[0]).toMatchObject({
      solution: 'código',
      solvedBy: 'alone',
      notes: 'anotação',
      difficulty: 'easy',
    });
    expect(exercises[1]?.solvedBy).toBe('help');
    const topics = await store.topics.list();
    expect(topics).toHaveLength(3);
    for (const topic of topics) {
      expect(topic).not.toHaveProperty('exercises');
      expect(topic).not.toHaveProperty('exercise');
    }
    expect(topics.find((t) => t.id === 't1')?.status).toBe('mastered');
    expect(await store.mistakes.list()).toHaveLength(1);
    // O tópico excluído continua como lápide, com o que tinha.
    const all = await store.topics.exportAll();
    expect(all.find((t) => t.id === 't4')?.exercises).toHaveLength(1);

    // Abrir de novo não duplica.
    const again = new DexieDataStore(new CareerDatabase(name));
    expect(await again.exercises.list()).toHaveLength(4);
  });
});

describe('backup antigo (exercícios dentro dos tópicos)', () => {
  async function oldBackupText() {
    const source = createStore();
    const track = await source.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const topic = await source.topics.create({
      ...newTopic(track.id, 'for-each', 0),
      exercises: [
        { id: 'x1', title: 'Desafio 01: Soma', attempt: 'int s;', solvedAlone: true },
        { id: 'x2', title: 'Desafio 02: Média', solvedAlone: false },
      ],
    });
    await source.mistakes.create({ title: 'Erro', date: '2026-12-01', topicId: topic.id });
    const backup = await source.exportBackup(clock);
    // Arquivos antigos não tinham a lista de exercícios.
    const { exercises: _none, ...old } = backup;
    return { text: JSON.stringify(old), topicId: topic.id };
  }

  it('lê o arquivo antigo e mostra os exercícios no resumo', async () => {
    const { text } = await oldBackupText();
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.data.exercises.map((e) => e.id)).toEqual(['x1', 'x2']);
  });

  it.each(['replace', 'merge'] as const)(
    'importa (%s) com os exercícios migrados',
    async (mode) => {
      const { text, topicId } = await oldBackupText();
      const parsed = parseBackup(text);
      if (!parsed.ok) throw new Error(parsed.error);
      const target = createStore();
      await target.importBackup(parsed.data, mode);
      // Duas vezes, para provar que não duplica.
      await target.importBackup(parsed.data, 'merge');
      const exercises = await target.exercises.list();
      expect(exercises.map((e) => [e.id, e.number, e.title, e.topicIds])).toEqual([
        ['x1', 1, 'Soma', [topicId]],
        ['x2', 2, 'Média', [topicId]],
      ]);
      expect(exercises[0]?.solvedBy).toBe('alone');
      const [topic] = await target.topics.list();
      expect(topic).not.toHaveProperty('exercises');
      expect(await target.mistakes.list()).toHaveLength(1);

      // E o backup novo leva os exercícios.
      const fresh = await target.exportBackup(clock);
      expect(fresh.exercises).toHaveLength(2);
    },
  );
});

describe('migração do banco para a versão 8 (revisão estilo Anki)', () => {
  it('tópico com revisão marcada ganha a tarefa "Revisar:", sem tocar no resto', async () => {
    const name = `test-v7-${Math.random()}`;
    const old = new Dexie(name);
    old.version(7).stores({ ...V6_STORES, exercises: 'id, trackId, updatedAt' });
    await old.open();
    await old.table('tracks').put({
      id: 'java',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Java',
      color: 'orange',
      order: 0,
    });
    await old
      .table('topics')
      .bulkPut([
        oldTopic('t1', 0, { reviewDue: '2026-12-21', explanation: 'x' }),
        oldTopic('t2', 1, { status: 'mastered', reviewDue: '2026-12-21' }),
        oldTopic('t3', 2),
      ]);
    const later = {
      id: 'later',
      createdAt: stamp,
      updatedAt: stamp,
      title: 'Revisar: anotação',
      category: 'review',
      status: 'done',
      dueDate: '2026-12-22',
      tags: [],
      recurrence: 'none',
      reviewOf: 'x',
    };
    await old.table('tasks').put(later);
    await old.table('exercises').put({
      id: 'e1',
      createdAt: stamp,
      updatedAt: stamp,
      trackId: 'java',
      number: 1,
      title: 'Soma',
      topicIds: ['t1'],
    });
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name));
    const tasks = await store.tasks.list();
    expect(tasks).toHaveLength(2);
    expect(tasks.find((t) => t.id === 'later')).toEqual(later);
    expect(tasks.find((t) => t.topicId === 't1')).toMatchObject({
      title: 'Revisar: Tópico t1',
      category: 'review',
      status: 'todo',
      dueDate: '2026-12-21',
      tags: ['Java'],
      recurrence: 'none',
    });
    expect(await store.exercises.list()).toHaveLength(1);
    expect((await store.topics.list()).map((t) => t.reviewDue)).toEqual([
      '2026-12-21',
      '2026-12-21',
      undefined,
    ]);

    // Abrir de novo não duplica.
    const again = new DexieDataStore(new CareerDatabase(name));
    expect(await again.tasks.list()).toHaveLength(2);
  });

  it('backup antigo com revisão marcada ganha a tarefa ao importar, uma vez só', async () => {
    const source = createStore();
    const track = await source.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    await source.topics.create({ ...newTopic(track.id, 'if/else', 0), reviewDue: '2026-12-21' });
    const backup = await source.exportBackup(clock);
    const parsed = parseBackup(JSON.stringify(backup));
    if (!parsed.ok) throw new Error(parsed.error);
    const target = createStore();
    await target.importBackup(parsed.data, 'replace');
    await target.importBackup(parsed.data, 'merge');
    const tasks = await target.tasks.list();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ title: 'Revisar: if/else', dueDate: '2026-12-21' });
  });
});

describe('migração do banco para a versão 9 (glossário de termos)', () => {
  it('cria a tabela de termos sem mexer em nada do que já existe', async () => {
    const name = `test-v8-${Math.random()}`;
    const old = new Dexie(name);
    old.version(8).stores({ ...V6_STORES, exercises: 'id, trackId, updatedAt' });
    await old.open();
    await old.table('tracks').put({
      id: 'java',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Java',
      color: 'orange',
      order: 0,
    });
    await old
      .table('topics')
      .bulkPut([
        oldTopic('t1', 0, { reviewDue: '2026-12-21', explanation: 'x' }),
        oldTopic('t2', 1),
      ]);
    await old.table('exercises').bulkPut(
      Array.from({ length: 20 }, (_, i) => ({
        id: `e${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        trackId: 'java',
        number: i + 1,
        title: `Exercício ${i + 1}`,
        topicIds: ['t1'],
      })),
    );
    await old.table('mistakes').bulkPut(
      Array.from({ length: 26 }, (_, i) => ({
        id: `m${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        title: `Erro ${i + 1}`,
        date: '2026-12-10',
        trackId: 'java',
      })),
    );
    const review = {
      id: 'r1',
      createdAt: stamp,
      updatedAt: stamp,
      title: 'Revisar: Tópico t1',
      category: 'review',
      status: 'todo',
      dueDate: '2026-12-21',
      tags: ['Java'],
      recurrence: 'none',
      topicId: 't1',
    };
    await old.table('tasks').put(review);
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name));
    expect(await store.terms.list()).toEqual([]);
    expect(await store.exercises.list()).toHaveLength(20);
    expect(await store.mistakes.list()).toHaveLength(26);
    expect(await store.tasks.list()).toEqual([review]);
    expect((await store.topics.list()).map((t) => [t.id, t.reviewDue])).toEqual([
      ['t1', '2026-12-21'],
      ['t2', undefined],
    ]);
    const term = await store.terms.create(newTerm('Trigger', { topicIds: ['t1'] }));
    expect(await store.terms.get(term.id)).toMatchObject({ name: 'Trigger', reviewStep: 0 });
  });
});

describe('backup com termos', () => {
  async function sourceWithTerms() {
    const source = createStore();
    const track = await source.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const topic = await source.topics.create(newTopic(track.id, 'Transações', 0));
    const race = await source.terms.create(
      newTerm('Race condition', {
        area: 'Backend',
        meaning: 'Duas execuções disputam o dado',
        topicIds: [topic.id],
        links: [{ id: 'l1', kind: 'ai', label: 'Conversa', text: 'trecho colado' }],
      }),
    );
    await source.terms.create(newTerm('SELECT FOR UPDATE', { relatedTermIds: [race.id] }));
    await source.settings.update({
      studyLimits: { newTermsPerDay: 3, termReviewsPerDay: 4, topicReviewsPerDay: 6 },
      termAreas: ['Backend', 'Mensageria'],
    });
    await source.mistakes.create({ title: 'Erro', date: '2026-12-01', topicId: topic.id });
    return source;
  }

  it.each(['replace', 'merge'] as const)('leva e traz os termos (%s)', async (mode) => {
    const source = await sourceWithTerms();
    const parsed = parseBackup(JSON.stringify(await source.exportBackup(clock)));
    if (!parsed.ok) throw new Error(parsed.error);
    const target = createStore();
    await target.terms.create(newTerm('Já estava aqui'));
    await target.importBackup(parsed.data, mode);
    // Duas vezes, para provar que não duplica.
    await target.importBackup(parsed.data, 'merge');
    const terms = await target.terms.list();
    expect(terms.map((t) => t.name).sort()).toEqual(
      mode === 'merge'
        ? ['Já estava aqui', 'Race condition', 'SELECT FOR UPDATE']
        : ['Race condition', 'SELECT FOR UPDATE'],
    );
    expect(terms.find((t) => t.name === 'Race condition')?.links[0]?.text).toBe('trecho colado');
    const settings = await target.settings.get();
    expect(settings.studyLimits).toEqual({
      newTermsPerDay: 3,
      termReviewsPerDay: 4,
      topicReviewsPerDay: 6,
    });
    expect(settings.termAreas).toEqual(['Backend', 'Mensageria']);
    expect(await target.mistakes.list()).toHaveLength(1);
  });

  it.each(['replace', 'merge'] as const)(
    'backup antigo, sem termos, importa (%s) sem perder nada',
    async (mode) => {
      const source = await sourceWithTerms();
      const backup = await source.exportBackup(clock);
      // Arquivos de antes do glossário não tinham termos nem limites.
      const { terms: _terms, ...old } = backup;
      const { studyLimits: _limits, termAreas: _areas, ...oldSettings } = old.settings;
      const parsed = parseBackup(JSON.stringify({ ...old, settings: oldSettings }));
      if (!parsed.ok) throw new Error(parsed.error);
      expect(parsed.data.terms).toEqual([]);

      const target = createStore();
      const mine = await target.terms.create(newTerm('Meu termo'));
      await target.importBackup(parsed.data, mode);
      // Substituir fica exatamente com o backup; Mesclar mantém o que já havia.
      expect((await target.terms.list()).map((t) => t.id)).toEqual(
        mode === 'merge' ? [mine.id] : [],
      );
      expect(await target.topics.list()).toHaveLength(1);
      expect(await target.mistakes.list()).toHaveLength(1);
      expect(await target.tracks.list()).toHaveLength(1);
    },
  );
});

describe('migração do banco para a versão 10 (fontes em "Onde estudei")', () => {
  it('a "Resposta do Claude" vira uma fonte do tipo Claude, sem perder nada', async () => {
    const name = `test-v9-${Math.random()}`;
    const old = new Dexie(name);
    old.version(9).stores({
      ...V6_STORES,
      exercises: 'id, trackId, updatedAt',
      terms: 'id, updatedAt',
    });
    await old.open();
    await old.table('tracks').put({
      id: 'java',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Java',
      color: 'orange',
      order: 0,
    });
    const video = { id: 'l1', kind: 'video', label: 'Aula', url: 'https://example.com/aula' };
    await old
      .table('topics')
      .bulkPut([
        oldTopic('t1', 0, { reference: 'Resposta colada do chat', links: [video] }),
        oldTopic('t2', 1, { reference: '   ' }),
        oldTopic('t3', 2, { explanation: 'Minha explicação' }),
      ]);
    await old.table('exercises').bulkPut(
      Array.from({ length: 20 }, (_, i) => ({
        id: `e${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        trackId: 'java',
        number: i + 1,
        title: `Exercício ${i + 1}`,
        topicIds: ['t1'],
      })),
    );
    await old.table('mistakes').bulkPut(
      Array.from({ length: 26 }, (_, i) => ({
        id: `m${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        title: `Erro ${i + 1}`,
        date: '2026-12-10',
        trackId: 'java',
      })),
    );
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name));
    const topics = await store.topics.list();
    const [t1, t2, t3] = topics;
    expect(t1?.links).toEqual([
      {
        id: 'claude-t1',
        kind: 'claude',
        label: 'Resposta do Claude',
        text: 'Resposta colada do chat',
      },
      video,
    ]);
    expect(t2?.links).toEqual([]);
    expect(t3?.explanation).toBe('Minha explicação');
    for (const topic of topics) {
      expect(topic).not.toHaveProperty('reference');
      expect(topic.updatedAt).toBe(stamp);
    }
    expect(await store.exercises.list()).toHaveLength(20);
    expect(await store.mistakes.list()).toHaveLength(26);
  });
});

describe('backup antigo (com "Resposta do Claude")', () => {
  async function oldBackupText() {
    const source = createStore();
    const track = await source.tracks.create({ name: 'Java', color: 'orange', order: 0 });
    const topic = await source.topics.create(newTopic(track.id, 'Streams', 0));
    await source.mistakes.create({ title: 'Erro', date: '2026-12-01', topicId: topic.id });
    const backup = await source.exportBackup(clock);
    // Arquivos antigos guardavam o texto colado no campo "reference".
    const topics = backup.topics.map((t) => ({ ...t, reference: 'Texto do chat' }));
    return { text: JSON.stringify({ ...backup, topics }), topicId: topic.id };
  }

  it.each(['replace', 'merge'] as const)('importa (%s) com o texto virando fonte', async (mode) => {
    const { text, topicId } = await oldBackupText();
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    const target = createStore();
    await target.importBackup(parsed.data, mode);
    // Duas vezes, para provar que não duplica.
    await target.importBackup(parsed.data, 'merge');
    const [topic] = await target.topics.list();
    expect(topic).not.toHaveProperty('reference');
    expect(topic?.links).toEqual([
      {
        id: `claude-${topicId}`,
        kind: 'claude',
        label: 'Resposta do Claude',
        text: 'Texto do chat',
      },
    ]);
    expect(await target.mistakes.list()).toHaveLength(1);
  });
});

describe('migração do banco para a versão 11 (projetos)', () => {
  it('cria a tabela de projetos sem mexer em nada do que já existe', async () => {
    const name = `test-v10-${Math.random()}`;
    const old = new Dexie(name);
    old.version(10).stores({
      ...V6_STORES,
      exercises: 'id, trackId, updatedAt',
      terms: 'id, updatedAt',
    });
    await old.open();
    await old.table('tracks').put({
      id: 'java',
      createdAt: stamp,
      updatedAt: stamp,
      name: 'Java',
      color: 'orange',
      order: 0,
    });
    await old.table('topics').put(oldTopic('t1', 0));
    await old.table('exercises').bulkPut(
      Array.from({ length: 20 }, (_, i) => ({
        id: `e${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        trackId: 'java',
        number: i + 1,
        title: `Exercício ${i + 1}`,
        topicIds: ['t1'],
      })),
    );
    await old.table('mistakes').bulkPut(
      Array.from({ length: 26 }, (_, i) => ({
        id: `m${i + 1}`,
        createdAt: stamp,
        updatedAt: stamp,
        title: `Erro ${i + 1}`,
        date: '2026-12-10',
        trackId: 'java',
      })),
    );
    old.close();

    const store = new DexieDataStore(new CareerDatabase(name));
    expect(await store.projects.list()).toEqual([]);
    expect(await store.exercises.list()).toHaveLength(20);
    expect(await store.mistakes.list()).toHaveLength(26);
    expect(await store.topics.list()).toHaveLength(1);
    const project = await store.projects.create({ name: 'Portfólio', status: 'idea', stack: [] });
    expect(await store.projects.get(project.id)).toMatchObject({ name: 'Portfólio' });
  });
});

describe('backup com projetos', () => {
  async function sourceWithProjects() {
    const source = createStore();
    await source.projects.create({
      name: 'api-de-estoque',
      status: 'active',
      stack: ['Node.js'],
      repoUrl: 'https://github.com/fulano/api-de-estoque',
      github: {
        repoId: 101,
        fullName: 'fulano/api-de-estoque',
        url: 'https://github.com/fulano/api-de-estoque',
        topics: [],
        stars: 0,
        fork: false,
        archived: false,
        readme: '# API',
        commitDays: { '2026-12-18': 3 },
        syncedAt: clock.toISOString(),
      },
    });
    await source.settings.update({
      githubUser: 'fulano',
      githubIgnored: ['fulano/fork-de-curso'],
      projectStaleDays: 14,
      githubSyncedAt: clock.toISOString(),
    });
    await source.mistakes.create({ title: 'Erro', date: '2026-12-01' });
    return source;
  }

  it.each(['replace', 'merge'] as const)('leva e traz os projetos (%s)', async (mode) => {
    const source = await sourceWithProjects();
    const backup = await source.exportBackup(clock);
    // A última busca no GitHub é do aparelho: não vai no arquivo.
    expect(backup.settings).not.toHaveProperty('githubSyncedAt');
    const parsed = parseBackup(JSON.stringify(backup));
    if (!parsed.ok) throw new Error(parsed.error);
    const target = createStore();
    await target.importBackup(parsed.data, mode);
    // Duas vezes, para provar que não duplica.
    await target.importBackup(parsed.data, 'merge');
    const [project, ...rest] = await target.projects.list();
    expect(rest).toEqual([]);
    expect(project?.github).toMatchObject({ readme: '# API', commitDays: { '2026-12-18': 3 } });
    const settings = await target.settings.get();
    expect(settings).toMatchObject({
      githubUser: 'fulano',
      githubIgnored: ['fulano/fork-de-curso'],
      projectStaleDays: 14,
    });
    expect(settings.githubSyncedAt).toBeUndefined();
    expect(await target.mistakes.list()).toHaveLength(1);
  });

  it.each(['replace', 'merge'] as const)(
    'backup antigo, sem projetos, importa (%s) sem perder nada',
    async (mode) => {
      const source = await sourceWithProjects();
      const backup = await source.exportBackup(clock);
      const { projects: _projects, ...old } = backup;
      const parsed = parseBackup(JSON.stringify(old));
      if (!parsed.ok) throw new Error(parsed.error);
      expect(parsed.data.projects).toEqual([]);

      const target = createStore();
      const mine = await target.projects.create({ name: 'Meu', status: 'idea', stack: [] });
      await target.importBackup(parsed.data, mode);
      expect((await target.projects.list()).map((p) => p.id)).toEqual(
        mode === 'merge' ? [mine.id] : [],
      );
      expect(await target.mistakes.list()).toHaveLength(1);
    },
  );
});
