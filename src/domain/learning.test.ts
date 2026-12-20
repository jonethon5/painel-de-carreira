import { describe, expect, it } from 'vitest';
import { at, makeTask, makeTopic } from '../test/factories';
import {
  canMaster,
  cycleSteps,
  dueTopics,
  explanationCheckPrompt,
  exercisePrompt,
  exercisesAttempted,
  masteryBlockers,
  materialPrompt,
  newTopic,
  nextExercisePrompt,
  nextOrder,
  openStudyTask,
  reviewForecast,
  reviewOutcome,
  solutionCheckPrompt,
  solvedAnyAlone,
  studyAgenda,
  topicEditPatch,
  topicStatusPatch,
  trackProgress,
} from './learning';
import type { Track } from './types';

const now = at('2026-12-19T10:00:00');
const today = '2026-12-19';

const java: Track = {
  id: 'java',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  name: 'Java',
  color: 'orange',
  order: 0,
};

const ready = {
  explanation: 'Percorre cada item da coleção sem índice.',
  explainedAlone: true,
  solvedAlone: true,
};

describe('aprendizado: regra do Dominado', () => {
  it('só libera com explicação sem olhar e exercício sem ajuda', () => {
    expect(canMaster(makeTopic())).toBe(false);
    expect(masteryBlockers(makeTopic())).toHaveLength(3);
    expect(masteryBlockers(makeTopic({ ...ready, solvedAlone: false }))).toEqual([
      'Resolver um exercício sem ajuda',
    ]);
    expect(canMaster(makeTopic(ready))).toBe(true);
  });

  it('"li e entendi" não vira Dominado', () => {
    expect(topicStatusPatch(makeTopic({ status: 'studying' }), 'mastered', now)).toBeNull();
    const ok = topicStatusPatch(makeTopic({ ...ready, status: 'practicing' }), 'mastered', now);
    expect(ok).toEqual({ status: 'mastered', masteredAt: now.toISOString() });
  });

  it('sair do Dominado limpa a data', () => {
    const topic = makeTopic({ ...ready, status: 'mastered', masteredAt: now.toISOString() });
    expect(topicStatusPatch(topic, 'practicing', now)).toEqual({
      status: 'practicing',
      masteredAt: undefined,
    });
  });
});

describe('aprendizado: edição do tópico', () => {
  it('escrever o palpite tira do Não iniciado', () => {
    expect(topicEditPatch(makeTopic(), { guess: 'um for mais curto' }, today).status).toBe(
      'studying',
    );
    expect(topicEditPatch(makeTopic(), { guess: '   ' }, today).status).toBeUndefined();
  });

  it('a primeira explicação agenda a revisão para amanhã', () => {
    const patch = topicEditPatch(makeTopic({ status: 'studying' }), ready, today);
    expect(patch.reviewDue).toBe('2026-12-20');
    expect(patch.reviewStep).toBe(0);
    const scheduled = makeTopic({ status: 'studying', reviewDue: '2026-12-25', reviewStep: 2 });
    expect(topicEditPatch(scheduled, ready, today).reviewDue).toBeUndefined();
  });

  it('desmarcar "explicar sem olhar" tira do Dominado', () => {
    const topic = makeTopic({ ...ready, status: 'mastered', reviewDue: '2026-12-25' });
    const patch = topicEditPatch(topic, { explainedAlone: false }, today);
    expect(patch.status).toBe('practicing');
    expect(patch.masteredAt).toBeUndefined();
  });
});

describe('aprendizado: revisão espaçada', () => {
  it('lembrou: 1 → 3 → 7 → 21 dias, depois manutenção', () => {
    let topic = makeTopic({ reviewStep: 0, reviewDue: today });
    const dues: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const patch = reviewOutcome(topic, true, today, now);
      dues.push(patch.reviewDue ?? '');
      topic = { ...topic, ...patch };
    }
    expect(dues).toEqual(['2026-12-22', '2026-12-26', '2027-01-09', '2027-02-17', '2027-02-17']);
    expect(topic.reviewStep).toBe(4);
  });

  it('não lembrou: volta para amanhã e sai do Dominado', () => {
    const topic = makeTopic({ ...ready, status: 'mastered', reviewStep: 3, reviewDue: today });
    const patch = reviewOutcome(topic, false, today, now);
    expect(patch).toMatchObject({ reviewStep: 0, reviewDue: '2026-12-20', status: 'practicing' });
    expect(patch.lastReviewedAt).toBe(now.toISOString());
  });

  it('lista as revisões vencidas, as mais atrasadas primeiro', () => {
    const topics = [
      makeTopic({ title: 'hoje', reviewDue: today }),
      makeTopic({ title: 'futuro', reviewDue: '2026-12-30' }),
      makeTopic({ title: 'atrasado', reviewDue: '2026-12-10' }),
      makeTopic({ title: 'sem revisão' }),
    ];
    expect(dueTopics(topics, today).map((t) => t.title)).toEqual(['atrasado', 'hoje']);
  });
});

describe('aprendizado: progresso e ciclo', () => {
  it('conta por status e calcula a porcentagem dominada', () => {
    const progress = trackProgress(
      [
        makeTopic({ status: 'mastered' }),
        makeTopic({ status: 'studying', reviewDue: today }),
        makeTopic(),
        makeTopic({ status: 'mastered' }),
      ],
      today,
    );
    expect(progress).toMatchObject({ total: 4, percent: 50, due: 1 });
    expect(progress.byStatus.mastered).toBe(2);
    expect(trackProgress([], today).percent).toBe(0);
  });

  it('marca as etapas do ciclo feitas', () => {
    const steps = cycleSteps(makeTopic({ guess: 'x', attempt: 'código', explanation: 'y' }));
    expect(steps.map((s) => s.done)).toEqual([true, true, false, false]);
  });

  it('tópico novo vai para o fim da trilha', () => {
    expect(nextOrder([{ order: 0 }, { order: 4 }])).toBe(5);
    expect(newTopic('java', '  Streams ', 5)).toMatchObject({ title: 'Streams', order: 5 });
  });
});

describe('aprendizado: pedidos para o Claude', () => {
  it('pede exercício sem solução, comparando com a linguagem conhecida', () => {
    const withJs = { ...java, compareWith: 'JavaScript / Node' };
    const text = exercisePrompt(withJs, makeTopic({ guess: 'um for mais curto' }));
    expect(text).toContain('Java: for-each');
    expect(text).toContain('Já programo em JavaScript / Node');
    expect(text).toContain('equivalente em JavaScript / Node');
    expect(text).toContain('NÃO mostre a solução');
    expect(text).toContain('um for mais curto');
  });

  it('sem "comparar com", o pedido não fala de comparação', () => {
    const text = exercisePrompt(java, makeTopic());
    expect(text).not.toContain('Já programo');
    expect(text).not.toContain('equivalente');
  });

  it('corrige a explicação sem reescrever', () => {
    const text = explanationCheckPrompt(java, makeTopic(ready));
    expect(text).toContain(ready.explanation);
    expect(text).toContain('Não reescreva');
  });

  it('pede o material sempre na mesma estrutura, numerada', () => {
    const text = materialPrompt(java, makeTopic());
    for (const section of [
      '1. O que é',
      '2. Pra que serve',
      '3. Como funciona',
      '4. Exemplo mínimo',
      '5. Exemplo real',
      '6. Erros comuns',
      '7. Como cai em entrevista',
      '8. Perguntas com respostas',
    ]) {
      expect(text).toContain(section);
    }
    expect(text).not.toContain('Comparando com');
  });

  it('com "comparar com", o material ganha a seção de comparação', () => {
    const text = materialPrompt({ ...java, compareWith: 'JavaScript / Node' }, makeTopic());
    expect(text).toContain('6. Comparando com JavaScript / Node');
    expect(text).toContain('9. Perguntas com respostas');
  });
});

describe('aprendizado: tarefas de estudo e agenda', () => {
  it('acha a tarefa de estudo pendente mais próxima do tópico', () => {
    const topic = makeTopic({ id: 't1' });
    const tasks = [
      makeTask({ topicId: 't1', status: 'done', dueDate: '2026-12-18' }),
      makeTask({ topicId: 't1', dueDate: '2026-12-24', title: 'depois' }),
      makeTask({ topicId: 't1', dueDate: '2026-12-20', title: 'antes' }),
      makeTask({ topicId: 'outro', dueDate: '2026-12-19' }),
    ];
    expect(openStudyTask(topic, tasks)?.title).toBe('antes');
    expect(openStudyTask(makeTopic(), tasks)).toBeUndefined();
  });

  it('junta estudos e revisões dos próximos 7 dias, inclusive atrasados', () => {
    const a = makeTopic({ id: 'a', title: 'if/else', reviewDue: '2026-12-21' });
    const b = makeTopic({ id: 'b', title: 'switch', reviewDue: '2027-01-30' });
    const tasks = [
      makeTask({ topicId: 'b', dueDate: '2026-12-17' }),
      makeTask({ topicId: 'a', dueDate: '2026-12-30' }),
      makeTask({ topicId: 'a', dueDate: '2026-12-20', status: 'done' }),
      makeTask({ dueDate: '2026-12-20' }),
    ];
    const agenda = studyAgenda([a, b], tasks, today);
    expect(agenda.map((i) => `${i.date} ${i.kind} ${i.topic.title}`)).toEqual([
      '2026-12-17 study switch',
      '2026-12-21 review if/else',
    ]);
  });
});

describe('reviewForecast', () => {
  it('separa as atrasadas e conta as revisões de cada dia à frente', () => {
    const today = '2026-12-19';
    const forecast = reviewForecast(
      [
        makeTopic({ reviewDue: '2026-12-15' }),
        makeTopic({ reviewDue: '2026-12-18' }),
        makeTopic({ reviewDue: today }),
        makeTopic({ reviewDue: '2026-12-21' }),
        makeTopic({ reviewDue: '2026-12-21' }),
        makeTopic({ reviewDue: '2027-03-01' }),
        makeTopic(),
      ],
      today,
      5,
    );
    expect(forecast.overdue).toBe(2);
    expect(forecast.days).toEqual([
      { date: '2026-12-19', count: 1 },
      { date: '2026-12-20', count: 0 },
      { date: '2026-12-21', count: 2 },
      { date: '2026-12-22', count: 0 },
      { date: '2026-12-23', count: 0 },
    ]);
  });
});

describe('aprendizado: vários exercícios no mesmo tópico', () => {
  const extra = (statement: string, attempt?: string, solvedAlone = false) => ({
    id: statement,
    statement,
    attempt,
    solvedAlone,
  });

  it('um exercício extra resolvido sem ajuda libera o Dominado', () => {
    const topic = makeTopic({
      ...ready,
      solvedAlone: false,
      exercises: [extra('somar pares'), extra('filtrar nomes', 'for (...)', true)],
    });
    expect(solvedAnyAlone(topic)).toBe(true);
    expect(masteryBlockers(topic)).toEqual([]);
    expect(canMaster(topic)).toBe(true);
  });

  it('extras sem "Resolvi sem ajuda" não liberam', () => {
    const topic = makeTopic({ ...ready, solvedAlone: false, exercises: [extra('a', 'x')] });
    expect(canMaster(topic)).toBe(false);
  });

  it('conta as soluções escritas e marca o passo Exercício no ciclo', () => {
    const topic = makeTopic({ exercises: [extra('a', 'código'), extra('b', '  ')] });
    expect(exercisesAttempted(topic)).toBe(1);
    expect(cycleSteps(topic).find((s) => s.key === 'exercise')?.done).toBe(true);
    expect(exercisesAttempted(makeTopic({ attempt: 'x', exercises: [extra('a', 'y')] }))).toBe(2);
  });

  it('pedido de outro exercício lista os anteriores e pede cenário diferente', () => {
    const topic = makeTopic({
      title: 'for-each',
      exercise: 'Somar os números\nde uma lista',
      exercises: [extra('Contar nomes com A'), extra('   ')],
    });
    const prompt = nextExercisePrompt(java, topic);
    expect(prompt).toContain('Estou estudando Java: for-each.');
    expect(prompt).toContain('1. Somar os números de uma lista');
    expect(prompt).toContain('2. Contar nomes com A');
    expect(prompt).not.toContain('3.');
    expect(prompt).toContain('cenário diferente');
    expect(prompt).toContain('NÃO mostre a solução');
  });

  it('pedido de outro exercício sem nenhum anterior não mostra a lista', () => {
    expect(nextExercisePrompt(java, makeTopic())).not.toContain('Já fiz');
  });

  it('confere a solução do exercício escolhido', () => {
    const topic = makeTopic({ exercise: 'primeiro', attempt: 'um' });
    const prompt = solutionCheckPrompt(java, topic, extra('segundo', 'dois'));
    expect(prompt).toContain('segundo');
    expect(prompt).toContain('dois');
    expect(prompt).not.toContain('primeiro');
    expect(solutionCheckPrompt(java, topic)).toContain('primeiro');
  });
});
