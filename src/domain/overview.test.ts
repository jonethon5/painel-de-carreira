import { describe, expect, it } from 'vitest';
import { at, makeAssessment, makeDiscipline, makeTopic } from '../test/factories';
import { collegeSnapshot, learningSnapshot, submissionsInPeriod } from './overview';

const now = at('2026-12-20T10:00:00');

describe('collegeSnapshot', () => {
  it('conta pendências e acha o próximo prazo só das disciplinas em andamento', () => {
    const active = makeDiscipline({
      id: 'a',
      name: 'Back End',
      lessons: [{ id: 'l', title: 'Aula 1', items: [{ id: 'i', kind: 'video', progress: 50 }] }],
    });
    const done = makeDiscipline({ id: 'd', status: 'done' });
    const soon = makeAssessment({ disciplineId: 'a', title: 'APOL', closesDate: '2026-12-22' });
    const later = makeAssessment({ disciplineId: 'a', title: 'Prova', closesDate: '2027-01-18' });
    const graded = makeAssessment({
      disciplineId: 'a',
      weight: 15,
      grade: 90,
      submittedDate: '2026-12-01',
      closesDate: '2026-12-01',
    });
    const other = makeAssessment({ disciplineId: 'd', closesDate: '2026-12-21' });
    const snap = collegeSnapshot([active, done], [soon, later, graded, other], now);
    expect(snap.active).toBe(1);
    expect(snap.pending).toBe(2);
    expect(snap.next?.assessment.title).toBe('APOL');
    expect(snap.average).toBe(90);
    expect(snap.engagement).toBe(50);
  });

  it('sem faculdade, tudo vazio', () => {
    expect(collegeSnapshot([], [], now)).toMatchObject({
      active: 0,
      pending: 0,
      average: null,
      engagement: null,
    });
  });
});

describe('submissionsInPeriod', () => {
  it('conta as entregas dentro do período', () => {
    const items = [
      makeAssessment({ submittedDate: '2026-12-14' }),
      makeAssessment({ submittedDate: '2026-12-20' }),
      makeAssessment({ submittedDate: '2026-12-01' }),
      makeAssessment(),
    ];
    expect(
      submissionsInPeriod(items, { preset: '7d', start: '2026-12-14', end: '2026-12-20' }),
    ).toBe(2);
  });
});

describe('learningSnapshot', () => {
  it('porcentagem de tópicos dominados', () => {
    const snap = learningSnapshot([
      makeTopic({ status: 'mastered' }),
      makeTopic({ status: 'practicing' }),
      makeTopic({ status: 'not_started' }),
      makeTopic({ status: 'studying' }),
    ]);
    expect(snap).toEqual({ topics: 4, mastered: 1, studying: 2, percent: 25 });
  });
});
