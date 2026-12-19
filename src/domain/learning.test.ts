import { describe, expect, it } from 'vitest';
import { at, makeTopic } from '../test/factories';
import {
  canMaster,
  cycleSteps,
  dueTopics,
  explanationCheckPrompt,
  exercisePrompt,
  masteryBlockers,
  newTopic,
  nextOrder,
  reviewOutcome,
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
    const text = exercisePrompt(java, makeTopic({ guess: 'um for mais curto' }));
    expect(text).toContain('Java: for-each');
    expect(text).toContain('JavaScript / Node');
    expect(text).toContain('NÃO mostre a solução');
    expect(text).toContain('um for mais curto');
    expect(exercisePrompt({ ...java, compareWith: 'Python' }, makeTopic())).toContain('Python');
  });

  it('corrige a explicação sem reescrever', () => {
    const text = explanationCheckPrompt(java, makeTopic(ready));
    expect(text).toContain(ready.explanation);
    expect(text).toContain('Não reescreva');
  });
});
