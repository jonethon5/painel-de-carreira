import { describe, expect, it } from 'vitest';
import { at, makeTask, makeTopic } from '../test/factories';
import {
  cycleSteps,
  openStudyTask,
  reviewStepLabel,
  studyAgenda,
  topicEditPatch,
} from './learning';
import {
  firstReviewPatch,
  inReview,
  nextReviewStep,
  reviewOutcome,
  reviewSchedule,
  reviewTaskPlan,
  withReviewTasks,
} from './review';
import type { Track } from './types';

const now = at('2026-12-19T10:00:00');
const today = '2026-12-19';
const java = { id: 'java', name: 'Java' } as Track;

describe('revisão: notas no estilo Anki', () => {
  it('passos: errei volta ao início, difícil repete, bom avança, fácil pula', () => {
    expect(nextReviewStep(2, 'again')).toBe(0);
    expect(nextReviewStep(2, 'hard')).toBe(2);
    expect(nextReviewStep(2, 'good')).toBe(3);
    expect(nextReviewStep(2, 'easy')).toBe(4);
    // Depois do último (90 dias), fica nele.
    expect(nextReviewStep(5, 'good')).toBe(5);
    expect(nextReviewStep(4, 'easy')).toBe(5);
    // Registros antigos com etapa de "manutenção" (4) continuam válidos.
    expect(nextReviewStep(4, 'hard')).toBe(4);
  });

  it('bom sempre: 1 → 3 → 7 → 21 → 45 → 90 → 90 dias', () => {
    let topic = makeTopic({ reviewStep: 0, reviewDue: today });
    const days: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      days.push(reviewSchedule(topic, 'good', today).days);
      topic = { ...topic, ...reviewOutcome(topic, 'good', today, now) };
    }
    expect(days).toEqual([3, 7, 21, 45, 90, 90]);
  });

  it('a data de cada botão', () => {
    const topic = makeTopic({ reviewStep: 1, reviewDue: today });
    expect(reviewSchedule(topic, 'again', today).due).toBe('2026-12-20');
    expect(reviewSchedule(topic, 'hard', today).due).toBe('2026-12-22');
    expect(reviewSchedule(topic, 'good', today).due).toBe('2026-12-26');
    expect(reviewSchedule(topic, 'easy', today).due).toBe('2027-01-09');
  });

  it('guarda o histórico (data e nota) e errar tira do Dominado', () => {
    const topic = makeTopic({ status: 'mastered', reviewStep: 3, reviewDue: today });
    const patch = reviewOutcome(topic, 'again', today, now);
    expect(patch).toMatchObject({ reviewStep: 0, reviewDue: '2026-12-20', status: 'practicing' });
    expect(patch.lastReviewedAt).toBe(now.toISOString());
    expect(patch.reviewLog).toEqual([
      // `from`: a data marcada antes da revisão (para a conta do dia na Revisão de hoje).
      { at: now.toISOString(), grade: 'again', days: 1, due: '2026-12-20', from: today },
    ]);
    const after = reviewOutcome({ ...topic, ...patch }, 'good', '2026-12-20', now);
    expect(after.reviewLog?.map((e) => e.grade)).toEqual(['again', 'good']);
  });

  it('rótulo da etapa', () => {
    expect(reviewStepLabel(0)).toBe('Etapa 1 de 6 (1 dia)');
    expect(reviewStepLabel(5)).toBe('Etapa 6 de 6 (90 dias)');
    expect(reviewStepLabel(6)).toBe('Etapa 6 de 6 (90 dias)');
  });

  it('o ciclo conta como feito depois da revisão de 21 dias', () => {
    const done = (step: number) =>
      cycleSteps(makeTopic({ reviewStep: step })).find((s) => s.key === 'review')?.done;
    expect(done(3)).toBe(false);
    expect(done(4)).toBe(true);
  });
});

describe('revisão: quando começa', () => {
  it('escrever a explicação agenda, menos em tópico Dominado', () => {
    expect(topicEditPatch(makeTopic(), { explanation: 'x' }, today).reviewDue).toBe('2026-12-20');
    const mastered = makeTopic({ status: 'mastered', explainedAlone: true, solvedAlone: true });
    expect(topicEditPatch(mastered, { explanation: 'x' }, today).reviewDue).toBeUndefined();
  });

  it('pelo exercício: marca a data, mas mantém a mais próxima', () => {
    expect(firstReviewPatch(makeTopic(), '2026-12-22')).toEqual({
      reviewDue: '2026-12-22',
      reviewStep: 0,
    });
    expect(firstReviewPatch(makeTopic({ reviewDue: '2026-12-20' }), '2026-12-22')).toBeNull();
    expect(firstReviewPatch(makeTopic({ reviewDue: '2026-12-22' }), '2026-12-22')).toBeNull();
    expect(
      firstReviewPatch(makeTopic({ reviewDue: '2026-12-30', reviewStep: 2 }), '2026-12-22'),
    ).toEqual({ reviewDue: '2026-12-22', reviewStep: 2 });
    expect(firstReviewPatch(makeTopic({ status: 'mastered' }), '2026-12-22')).toBeNull();
  });

  it('tópico Dominado fica fora da fila', () => {
    expect(inReview(makeTopic({ reviewDue: today }))).toBe(true);
    expect(inReview(makeTopic({ reviewDue: today, status: 'mastered' }))).toBe(false);
    expect(inReview(makeTopic())).toBe(false);
  });
});

describe('revisão: tarefas', () => {
  it('cria "Revisar: <tópico>" na data, categoria Revisão, sem repetir', () => {
    const topic = makeTopic({ id: 't1', title: 'for-each', reviewDue: '2026-12-22' });
    const plan = reviewTaskPlan([topic], [], [java]);
    expect(plan.create).toEqual([
      {
        title: 'Revisar: for-each',
        category: 'review',
        status: 'todo',
        dueDate: '2026-12-22',
        tags: ['Java'],
        recurrence: 'none',
        topicId: 't1',
      },
    ]);
  });

  it('acompanha a data do tópico e não duplica', () => {
    const topic = makeTopic({ id: 't1', reviewDue: '2026-12-26' });
    const open = makeTask({ category: 'review', topicId: 't1', dueDate: '2026-12-22' });
    const extra = makeTask({ category: 'review', topicId: 't1', dueDate: '2026-12-23' });
    const plan = reviewTaskPlan([topic], [open, extra], [java]);
    expect(plan.create).toEqual([]);
    expect(plan.update).toEqual([
      { id: open.id, patch: { dueDate: '2026-12-26', recurrence: 'none' } },
    ]);
    expect(plan.remove).toEqual([extra.id]);
  });

  it('concluída na mesma data conta como feita; nova data cria a próxima', () => {
    const done = makeTask({
      category: 'review',
      topicId: 't1',
      status: 'done',
      dueDate: '2026-12-22',
    });
    const same = makeTopic({ id: 't1', reviewDue: '2026-12-22' });
    expect(reviewTaskPlan([same], [done], [java]).create).toEqual([]);
    const later = makeTopic({ id: 't1', reviewDue: '2026-12-29' });
    expect(reviewTaskPlan([later], [done], [java]).create).toHaveLength(1);
  });

  it('tópico Dominado, sem revisão ou excluído perde a tarefa aberta', () => {
    const tasks = ['a', 'b', 'c'].map((id) =>
      makeTask({ id: `task-${id}`, category: 'review', topicId: id, dueDate: today }),
    );
    const topics = [
      makeTopic({ id: 'a', status: 'mastered', reviewDue: today }),
      makeTopic({ id: 'b' }),
    ];
    expect(reviewTaskPlan(topics, tasks, [java]).remove).toEqual(['task-a', 'task-b', 'task-c']);
  });

  it('"Revisar depois" (sem tópico) e tarefas de estudo não são tocadas', () => {
    const later = makeTask({ category: 'review', reviewOf: 'x', dueDate: today });
    const study = makeTask({ category: 'study', topicId: 't1', dueDate: today });
    const plan = reviewTaskPlan([makeTopic({ id: 't1' })], [later, study], [java]);
    expect(plan).toEqual({ create: [], update: [], remove: [] });
  });

  it('aplica o plano numa lista (migração e backup)', () => {
    const topic = makeTopic({ id: 't1', reviewDue: '2026-12-22' });
    const mine = makeTask();
    const tasks = withReviewTasks(
      { topics: [topic], tasks: [mine], tracks: [java] },
      now,
      () => 'novo',
    );
    expect(tasks).toHaveLength(2);
    expect(tasks[1]).toMatchObject({ id: 'novo', title: `Revisar: ${topic.title}`, topicId: 't1' });
    // Rodar de novo não cria outra.
    expect(withReviewTasks({ topics: [topic], tasks, tracks: [java] }, now, () => 'x')).toEqual(
      tasks,
    );
  });

  it('a tarefa de revisão não vira a tarefa de estudo nem duplica na agenda', () => {
    const topic = makeTopic({ id: 't1', reviewDue: today });
    const review = makeTask({ category: 'review', topicId: 't1', dueDate: today });
    expect(openStudyTask(topic, [review])).toBeUndefined();
    const agenda = studyAgenda([topic], [review], today);
    expect(agenda.map((i) => i.kind)).toEqual(['review']);
  });
});
