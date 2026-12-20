import { describe, expect, it } from 'vitest';
import { at, makeTopic } from '../test/factories';
import {
  changeExercise,
  codeLines,
  exercisesPatch,
  exerciseStats,
  exerciseStatus,
  exerciseTitle,
  legacyExerciseId,
  newExercise,
  parsePastedExercise,
  topicExercises,
} from './exercises';
import { hintPrompt, nextExercisePrompt } from './learning';
import type { TopicExercise } from './types';

const now = at('2026-12-20T10:00:00');
const ex = (id: string, fields: Partial<TopicExercise> = {}): TopicExercise => ({
  id,
  solvedAlone: false,
  ...fields,
});

describe('exercícios: o primeiro antigo entra na lista', () => {
  it('mostra o exercício dos campos antigos primeiro, com id fixo', () => {
    const topic = makeTopic({
      id: 't1',
      exercise: 'Somar pares',
      attempt: 'código',
      solvedAlone: true,
      exercises: [ex('b', { statement: 'Outro' })],
    });
    const list = topicExercises(topic);
    expect(list.map((e) => e.id)).toEqual([legacyExerciseId(topic), 'b']);
    expect(list[0]).toMatchObject({
      statement: 'Somar pares',
      attempt: 'código',
      solvedAlone: true,
    });
  });

  it('tópico sem exercício antigo devolve só a lista', () => {
    expect(topicExercises(makeTopic({ exercises: [ex('a')] })).map((e) => e.id)).toEqual(['a']);
    expect(topicExercises(makeTopic())).toEqual([]);
  });

  it('ao gravar, a lista fica completa e os campos antigos são esvaziados', () => {
    const topic = makeTopic({ id: 't1', exercise: 'Somar pares' });
    const list = changeExercise(topicExercises(topic), 't1-1', { title: 'Soma' }, now);
    const patch = exercisesPatch(list);
    expect(patch).toMatchObject({ exercise: undefined, attempt: undefined, solvedAlone: false });
    const after = makeTopic({ ...topic, ...patch });
    expect(topicExercises(after)).toHaveLength(1);
    expect(topicExercises(after)[0]).toMatchObject({ id: 't1-1', title: 'Soma' });
  });
});

describe('exercícios: status e dados', () => {
  it('sem ajuda e com ajuda não valem juntos', () => {
    let list = [ex('a')];
    list = changeExercise(list, 'a', { solvedWithHelp: true }, now);
    expect(list[0] && exerciseStatus(list[0])).toBe('help');
    list = changeExercise(list, 'a', { solvedAlone: true }, now);
    expect(list[0]).toMatchObject({ solvedAlone: true, solvedWithHelp: false });
    expect(list[0] && exerciseStatus(list[0])).toBe('alone');
    expect(list[0]?.updatedAt).toBe(now.toISOString());
  });

  it('status pelo que já foi feito', () => {
    expect(exerciseStatus(ex('a'))).toBe('new');
    expect(exerciseStatus(ex('a', { attempt: '  ' }))).toBe('new');
    expect(exerciseStatus(ex('a', { attempt: 'for (...)' }))).toBe('trying');
  });

  it('conta por status', () => {
    const stats = exerciseStats([
      ex('a'),
      ex('b', { attempt: 'x' }),
      ex('c', { solvedWithHelp: true }),
      ex('d', { solvedAlone: true }),
      ex('e', { solvedAlone: true }),
    ]);
    expect(stats).toEqual({ total: 5, alone: 2, help: 1, trying: 1, todo: 1 });
  });

  it('título: o dado, a primeira linha do enunciado ou o número', () => {
    expect(exerciseTitle(ex('a', { title: ' Soma ' }), 0)).toBe('Soma');
    expect(exerciseTitle(ex('a', { statement: '\n## Contar vogais\nDetalhes' }), 0)).toBe(
      'Contar vogais',
    );
    expect(exerciseTitle(ex('a', { statement: 'x'.repeat(100) }), 0)).toHaveLength(78);
    expect(exerciseTitle(ex('a'), 2)).toBe('Exercício 3');
  });

  it('linhas de código ignoram as vazias', () => {
    expect(codeLines('a\n\n  b\n   \n')).toBe(2);
    expect(codeLines(undefined)).toBe(0);
  });

  it('novo exercício já sai com datas', () => {
    const created = newExercise(now, { title: 'X' });
    expect(created).toMatchObject({ title: 'X', solvedAlone: false });
    expect(created.createdAt).toBe(now.toISOString());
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
  it('pedido de outro exercício usa o título e pede o formato', () => {
    const topic = makeTopic({
      title: 'for-each',
      exercises: [ex('a', { title: 'Soma', statement: 'Somar pares' }), ex('b')],
    });
    const prompt = nextExercisePrompt(undefined, topic);
    expect(prompt).toContain('1. Soma (Somar pares)');
    expect(prompt).not.toContain('2.');
    expect(prompt).toContain('"Título: ..."');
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
