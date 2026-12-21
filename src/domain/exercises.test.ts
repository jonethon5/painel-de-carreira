import { describe, expect, it } from 'vitest';
import { makeExercise, makeTopic } from '../test/factories';
import { migrateBackupExercises, migrateTopicExercises } from './exerciseMigration';
import {
  codeLines,
  exerciseCode,
  exerciseStats,
  exerciseStatus,
  legacyExerciseId,
  newTrackExercise,
  nextExerciseNumber,
  parsePastedExercise,
  splitExerciseNumber,
  statementTitle,
  topicExerciseList,
  topicExercises,
  trackExercises,
  withoutTopic,
  withTopic,
} from './exercises';
import { canMaster, hintPrompt, nextExercisePrompt, topicEditPatch } from './learning';
import type { BackupData, TopicExercise } from './types';

const inner = (id: string, fields: Partial<TopicExercise> = {}): TopicExercise => ({
  id,
  solvedAlone: false,
  ...fields,
});

describe('exercícios da trilha: número e listas', () => {
  it('código curto com dois dígitos', () => {
    expect(exerciseCode({ number: 1 })).toBe('d01');
    expect(exerciseCode({ number: 20 })).toBe('d20');
    expect(exerciseCode({ number: 123 })).toBe('d123');
  });

  it('próximo número é o maior da trilha + 1', () => {
    const list = [
      makeExercise({ trackId: 'java', number: 3 }),
      makeExercise({ trackId: 'java', number: 7 }),
      makeExercise({ trackId: 'sql', number: 40 }),
    ];
    expect(nextExerciseNumber(list, 'java')).toBe(8);
    expect(nextExerciseNumber(list, 'react')).toBe(1);
  });

  it('lista da trilha e do tópico em ordem de número', () => {
    const a = makeExercise({ trackId: 'java', number: 2, topicIds: ['t1'] });
    const b = makeExercise({ trackId: 'java', number: 1, topicIds: ['t2', 't1'] });
    const c = makeExercise({ trackId: 'sql', number: 1, topicIds: ['t3'] });
    expect(trackExercises([a, b, c], 'java')).toEqual([b, a]);
    expect(topicExerciseList([a, b, c], 't1')).toEqual([b, a]);
    expect(topicExerciseList([a, b, c], 't9')).toEqual([]);
  });

  it('ligar e desligar tópicos sem repetir', () => {
    expect(withTopic(['a'], 'b')).toEqual(['a', 'b']);
    expect(withTopic(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(withoutTopic(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('cadastro rápido: título e dificuldade', () => {
    expect(newTrackExercise('java', 4, { title: ' Soma ', difficulty: 'easy' })).toEqual({
      trackId: 'java',
      number: 4,
      title: 'Soma',
      difficulty: 'easy',
      statement: undefined,
      topicIds: [],
    });
  });

  it('status pelo resultado e pela solução', () => {
    expect(exerciseStatus({})).toBe('new');
    expect(exerciseStatus({ solution: '  ' })).toBe('new');
    expect(exerciseStatus({ solution: 'for (...)' })).toBe('trying');
    expect(exerciseStatus({ solvedBy: 'help' })).toBe('help');
    expect(exerciseStatus({ solvedBy: 'alone', solution: 'x' })).toBe('alone');
    expect(
      exerciseStats([{}, { solution: 'x' }, { solvedBy: 'help' }, { solvedBy: 'alone' }]),
    ).toEqual({ total: 4, alone: 1, help: 1, trying: 1, todo: 1 });
  });

  it('título a partir do enunciado', () => {
    expect(statementTitle('\n## Contar vogais\nDetalhes')).toBe('Contar vogais');
    expect(statementTitle('x'.repeat(100))).toHaveLength(78);
    expect(statementTitle('  ')).toBeUndefined();
  });

  it('linhas de código ignoram as vazias', () => {
    expect(codeLines('a\n\n  b\n   \n')).toBe(2);
    expect(codeLines(undefined)).toBe(0);
  });
});

describe('exercícios: número no título', () => {
  it.each([
    ['Desafio 07: Soma de pares', 7, 'Soma de pares'],
    ['Desafio 12 - Média', 12, 'Média'],
    ['d03 Contar vogais', 3, 'Contar vogais'],
    ['Exercício 5', 5, ''],
    ['Dobro de um número', undefined, 'Dobro de um número'],
    ['Soma de 3 números', undefined, 'Soma de 3 números'],
  ])('%s', (title, number, name) => {
    expect(splitExerciseNumber(title)).toEqual(number === undefined ? { name } : { number, name });
  });
});

describe('migração: exercícios saem de dentro dos tópicos', () => {
  const now = '2026-12-10T12:00:00.000Z';

  it('cria um exercício por item, com o mesmo id e o tópico de origem', () => {
    const t1 = makeTopic({
      id: 't1',
      trackId: 'java',
      order: 0,
      exercises: [
        inner('a', {
          title: 'Desafio 01: Soma',
          difficulty: 'easy',
          statement: 'Some',
          attempt: 'int s;',
          solvedAlone: true,
          notes: 'ok',
          createdAt: now,
          updatedAt: now,
        }),
        inner('b', { title: 'Desafio 02: Média', solvedWithHelp: true }),
      ],
    });
    const t2 = makeTopic({
      id: 't2',
      trackId: 'java',
      order: 1,
      exercises: [inner('c', { statement: '## Contar vogais\nTexto' })],
    });
    const { created, topics } = migrateTopicExercises([t2, t1], []);
    expect(created.map((e) => [e.id, e.number, e.title, e.topicIds])).toEqual([
      ['a', 1, 'Soma', ['t1']],
      ['b', 2, 'Média', ['t1']],
      ['c', 3, 'Contar vogais', ['t2']],
    ]);
    expect(created[0]).toMatchObject({
      trackId: 'java',
      difficulty: 'easy',
      statement: 'Some',
      solution: 'int s;',
      solvedBy: 'alone',
      notes: 'ok',
      createdAt: now,
      updatedAt: now,
    });
    expect(created[1]?.solvedBy).toBe('help');
    // Sem datas próprias, usa as do tópico.
    expect(created[1]?.createdAt).toBe(t1.createdAt);
    expect(topics.map((t) => t.id)).toEqual(['t1', 't2']);
    for (const topic of topics) {
      expect(topic).not.toHaveProperty('exercises');
      expect(topic.solvedAlone).toBe(false);
    }
  });

  it('o exercício dos campos antigos do tópico também migra', () => {
    const topic = makeTopic({ id: 't1', exercise: 'Somar pares', attempt: 'x', solvedAlone: true });
    const { created, topics } = migrateTopicExercises([topic], []);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      id: legacyExerciseId(topic),
      title: 'Somar pares',
      statement: 'Somar pares',
      solution: 'x',
      solvedBy: 'alone',
      topicIds: ['t1'],
    });
    expect(topics[0]).not.toHaveProperty('exercise');
    expect(topics[0]).not.toHaveProperty('attempt');
  });

  it('número repetido ou ausente ganha o próximo livre da trilha', () => {
    const topic = makeTopic({
      trackId: 'java',
      exercises: [
        inner('a', { title: 'Desafio 02: A' }),
        inner('b', { title: 'Desafio 02: B' }),
        inner('c'),
        inner('d', { title: 'Desafio 05: D' }),
      ],
    });
    const other = makeTopic({
      trackId: 'sql',
      exercises: [inner('e', { title: 'Desafio 02: E' })],
    });
    const { created } = migrateTopicExercises(
      [topic, other],
      [makeExercise({ trackId: 'java', number: 1 })],
    );
    expect(created.map((e) => [e.id, e.number, e.title])).toEqual([
      ['a', 2, 'A'],
      ['b', 6, 'B'],
      ['c', 7, 'Exercício d07'],
      ['d', 5, 'D'],
      ['e', 2, 'E'],
    ]);
  });

  it('não duplica: rodar de novo não cria nada', () => {
    const topic = makeTopic({ exercises: [inner('a', { title: 'Soma' })] });
    const first = migrateTopicExercises([topic], []);
    const again = migrateTopicExercises(first.topics, first.created);
    expect(again).toEqual({ created: [], topics: [] });
    // Mesmo com o tópico ainda no formato antigo, o id que já existe não volta.
    expect(migrateTopicExercises([topic], first.created).created).toEqual([]);
  });

  it('tópico excluído fica como está', () => {
    const topic = makeTopic({ deletedAt: '2026-12-02T12:00:00.000Z', exercises: [inner('a')] });
    expect(migrateTopicExercises([topic], [])).toEqual({ created: [], topics: [] });
  });

  it('o Dominado continua valendo com o exercício migrado', () => {
    const topic = makeTopic({
      id: 't1',
      status: 'mastered',
      explanation: 'x',
      explainedAlone: true,
      exercises: [inner('a', { solvedAlone: true })],
    });
    const { created, topics } = migrateTopicExercises([topic], []);
    const after = topics[0];
    if (!after) throw new Error('tópico sumiu');
    expect(canMaster(after)).toBe(false);
    expect(canMaster(after, created)).toBe(true);
    expect(topicEditPatch(after, { notes: 'y' }, '2026-12-20', created).status).toBeUndefined();
  });

  it('backup antigo: os exercícios dos tópicos viram a lista nova', () => {
    const topic = makeTopic({ id: 't1', exercises: [inner('a', { title: 'Desafio 01: X' })] });
    const data = { topics: [topic], exercises: [] } as unknown as BackupData;
    const migrated = migrateBackupExercises(data);
    expect(migrated.exercises.map((e) => e.id)).toEqual(['a']);
    expect(migrated.topics[0]).not.toHaveProperty('exercises');
    expect(migrateBackupExercises(migrated)).toBe(migrated);
  });
});

describe('exercícios: colar do Claude', () => {
  it('lê título e nível do começo e deixa o resto como enunciado', () => {
    const parsed = parsePastedExercise(
      '**Título:** Canudo de boba\nNível: Médio\n\nVocê recebe uma lista...\nExemplo: [1, 2]',
    );
    expect(parsed).toEqual({
      title: 'Canudo de boba',
      difficulty: 'medium',
      statement: 'Você recebe uma lista...\nExemplo: [1, 2]',
    });
    expect(parsePastedExercise('Título: X\nDificuldade: fácil\nFaça').difficulty).toBe('easy');
  });

  it('sem cabeçalho, o texto fica inteiro', () => {
    expect(parsePastedExercise('Some os pares.\nTítulo: no meio')).toEqual({
      title: undefined,
      difficulty: undefined,
      statement: 'Some os pares.\nTítulo: no meio',
    });
    expect(parsePastedExercise('Nível: difícil\nFaça X').difficulty).toBe('hard');
  });
});

describe('exercícios: pedidos', () => {
  it('pedido de outro exercício lista os já feitos (antigos e ligados ao tópico)', () => {
    const topic = makeTopic({
      id: 't1',
      title: 'for-each',
      exercises: [inner('a', { title: 'Soma', statement: 'Somar pares' }), inner('b')],
    });
    const linked = makeExercise({ title: 'Contar vogais', topicIds: ['t1'] });
    const other = makeExercise({ title: 'De outro tópico', topicIds: ['t2'] });
    const prompt = nextExercisePrompt(undefined, topic, [linked, other]);
    expect(prompt).toContain('1. Soma (Somar pares)');
    expect(prompt).toContain('2. Contar vogais');
    expect(prompt).not.toContain('De outro tópico');
    expect(prompt).toContain('"Título: ..."');
    expect(topicExercises(topic)).toHaveLength(2);
  });

  it('pedido de dica não pede a resposta', () => {
    const prompt = hintPrompt(
      undefined,
      { title: 'for-each' },
      { statement: 'Soma', attempt: 'x' },
    );
    expect(prompt).toContain('UMA dica');
    expect(prompt).toContain('NÃO mostre o código');
    expect(prompt).toContain('x');
  });
});
