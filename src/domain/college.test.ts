import { describe, expect, it } from 'vitest';
import { at, makeAssessment, makeDiscipline } from '../test/factories';
import {
  assessmentFormSchema,
  assessmentState,
  collegeAgenda,
  courseProgress,
  deadlineTone,
  disciplineFormSchema,
  disciplineGrade,
  finalGradeOnCompletion,
  isPending,
  isRequired,
  nextDeadline,
  pendingCount,
  shouldSuggestCompletion,
  sortDisciplines,
  timeLeftLabel,
} from './college';

const now = at('2026-12-19T12:00:00');

describe('situação da avaliação', () => {
  it('sai das datas e da entrega', () => {
    const window = { opensDate: '2026-11-30', closesDate: '2027-01-18', closesTime: '22:00' };
    expect(assessmentState(makeAssessment(window), now)).toBe('open');
    expect(assessmentState(makeAssessment({ ...window, submittedDate: '2026-12-10' }), now)).toBe(
      'submitted',
    );
    expect(assessmentState(makeAssessment({ opensDate: '2027-01-04' }), now)).toBe('upcoming');
    expect(assessmentState(makeAssessment({ closesDate: '2026-11-30' }), now)).toBe('expired');
    expect(assessmentState(makeAssessment(), now)).toBe('undated');
  });

  it('sem hora, abre no começo do dia e fecha no fim', () => {
    const today = makeAssessment({ opensDate: '2026-12-19', closesDate: '2026-12-19' });
    expect(assessmentState(today, at('2026-12-19T00:00:01'))).toBe('open');
    expect(assessmentState(today, at('2026-12-19T23:59:00'))).toBe('open');
  });
});

describe('o que conta como pendência', () => {
  it('trabalhos e a chamada regular contam; as outras só se você for fazer', () => {
    expect(isRequired(makeAssessment({ call: 'regular' }))).toBe(true);
    expect(
      isRequired(makeAssessment({ kind: 'assignment', type: 'practical', call: undefined })),
    ).toBe(true);
    expect(isRequired(makeAssessment({ call: 'second_call' }))).toBe(false);
    expect(isRequired(makeAssessment({ call: 'final_exam', willTake: true }))).toBe(true);
  });

  it('entregue ou expirada não é mais pendência', () => {
    expect(isPending(makeAssessment({ closesDate: '2027-01-18' }), now)).toBe(true);
    expect(
      isPending(makeAssessment({ closesDate: '2027-01-18', submittedDate: '2026-12-01' }), now),
    ).toBe(false);
    expect(isPending(makeAssessment({ closesDate: '2026-12-01' }), now)).toBe(false);
  });
});

describe('prazo', () => {
  it('fica vermelho com menos de 3 dias e amarelo com menos de 10', () => {
    expect(deadlineTone(at('2026-12-21T12:00:00'), now)).toBe('critical');
    expect(deadlineTone(at('2026-12-25T12:00:00'), now)).toBe('warning');
    expect(deadlineTone(at('2027-01-18T22:00:00'), now)).toBe('ok');
  });

  it('diz quanto falta', () => {
    expect(
      timeLeftLabel(makeAssessment({ closesDate: '2026-12-19', closesTime: '22:00' }), now),
    ).toBe('fecha hoje às 22:00');
    expect(timeLeftLabel(makeAssessment({ closesDate: '2026-12-20' }), now)).toBe('fecha amanhã');
    expect(timeLeftLabel(makeAssessment({ closesDate: '2027-01-18' }), now)).toBe('faltam 30 dias');
    expect(timeLeftLabel(makeAssessment({ closesDate: '2026-11-30' }), now)).toBe(
      'fechou em 30/11',
    );
  });
});

describe('nota da disciplina', () => {
  it('faz a média ponderada do que já tem nota', () => {
    const grade = disciplineGrade([
      makeAssessment({ type: 'apol', weight: 15, grade: 100 }),
      makeAssessment({ type: 'apol', weight: 15, grade: 80 }),
      makeAssessment({ weight: 30 }),
      // 2ª chamada não entra enquanto você não decide fazer.
      makeAssessment({ call: 'second_call', weight: 30 }),
    ]);
    expect(grade).toEqual({ average: 90, gradedWeight: 30, totalWeight: 60 });
  });

  it('sem nota lançada, não há média', () => {
    expect(disciplineGrade([makeAssessment({ weight: 30 })]).average).toBeNull();
  });

  it('sem pesos, faz a média simples', () => {
    const grade = disciplineGrade([makeAssessment({ grade: 70 }), makeAssessment({ grade: 90 })]);
    expect(grade.average).toBe(80);
  });
});

describe('agenda da faculdade', () => {
  const web = makeDiscipline({ id: 'web', name: 'Web' });
  const old = makeDiscipline({ id: 'old', name: 'Antiga', status: 'done' });
  const late = makeAssessment({ disciplineId: 'web', title: 'Prova', closesDate: '2027-01-18' });
  const soon = makeAssessment({
    disciplineId: 'web',
    kind: 'assignment',
    type: 'practical',
    call: undefined,
    title: 'Trabalho',
    closesDate: '2026-12-22',
  });
  const undated = makeAssessment({ disciplineId: 'web', title: 'Sem data' });
  const done = makeAssessment({
    disciplineId: 'web',
    closesDate: '2026-12-20',
    submittedDate: '2026-12-18',
  });
  const fromOld = makeAssessment({ disciplineId: 'old', closesDate: '2026-12-20' });

  it('lista as pendências pelo prazo, sem data no fim e sem disciplinas concluídas', () => {
    const agenda = collegeAgenda([web, old], [late, soon, undated, done, fromOld], now);
    expect(agenda.map((e) => e.assessment.title)).toEqual(['Trabalho', 'Prova', 'Sem data']);
  });

  it('conta as pendências e acha o próximo prazo da disciplina', () => {
    expect(pendingCount('web', [late, soon, undated, done], now)).toBe(3);
    expect(nextDeadline('web', [late, soon, undated, done], now)?.id).toBe(soon.id);
  });
});

describe('curso', () => {
  it('conta as disciplinas por situação e ordena', () => {
    const list = [
      makeDiscipline({ name: 'B', status: 'done' }),
      makeDiscipline({ name: 'Z', status: 'in_progress' }),
      makeDiscipline({ name: 'A', status: 'in_progress' }),
      makeDiscipline({ name: 'C', status: 'upcoming' }),
    ];
    expect(courseProgress(list)).toEqual({
      in_progress: 2,
      extended: 0,
      upcoming: 1,
      done: 1,
      total: 4,
    });
    expect(sortDisciplines(list).map((d) => d.name)).toEqual(['A', 'Z', 'C', 'B']);
  });
});

describe('formulários da faculdade', () => {
  it('não aceita fechamento antes da abertura nem nota sem entrega', () => {
    const base = {
      disciplineId: 'web',
      kind: 'exam',
      type: 'objective',
      title: 'Prova',
      call: 'regular',
    };
    const wrongWindow = assessmentFormSchema.safeParse({
      ...base,
      opensDate: '2027-01-10',
      closesDate: '2027-01-05',
    });
    expect(wrongWindow.success).toBe(false);
    const gradeOnly = assessmentFormSchema.safeParse({ ...base, grade: 90 });
    expect(gradeOnly.error?.issues[0]?.path).toEqual(['submittedDate']);
    const sameDay = assessmentFormSchema.safeParse({
      ...base,
      opensDate: '2027-01-10',
      opensTime: '08:00',
      closesDate: '2027-01-10',
      closesTime: '22:00',
    });
    expect(sameDay.success).toBe(true);
  });

  it('não aceita disciplina que termina antes de começar', () => {
    const result = disciplineFormSchema.safeParse({
      name: 'Web',
      status: 'in_progress',
      startDate: '2026-12-05',
      endDate: '2026-10-19',
    });
    expect(result.error?.issues[0]?.path).toEqual(['endDate']);
  });
});

describe('sugerir conclusão da disciplina', () => {
  const disc = makeDiscipline({ id: 'd', endDate: '2026-12-05' });
  const done = makeAssessment({
    disciplineId: 'd',
    weight: 30,
    closesDate: '2026-12-01',
    submittedDate: '2026-11-30',
    grade: 80,
  });

  it('período acabou e tudo que conta foi entregue', () => {
    expect(shouldSuggestCompletion(disc, [done], now)).toBe(true);
  });

  it('não sugere com pendência, com prova perdida ou antes do fim', () => {
    const open = makeAssessment({ disciplineId: 'd', closesDate: '2027-01-18' });
    const missed = makeAssessment({ disciplineId: 'd', closesDate: '2026-12-01' });
    expect(shouldSuggestCompletion(disc, [done, open], now)).toBe(false);
    expect(shouldSuggestCompletion(disc, [done, missed], now)).toBe(false);
    expect(shouldSuggestCompletion({ ...disc, endDate: '2027-02-01' }, [done], now)).toBe(false);
    expect(shouldSuggestCompletion({ ...disc, status: 'done' }, [done], now)).toBe(false);
  });

  it('prova regular perdida não segura se fez a 2ª chamada', () => {
    const missed = makeAssessment({ disciplineId: 'd', closesDate: '2026-12-01' });
    const second = makeAssessment({
      disciplineId: 'd',
      call: 'second_call',
      willTake: true,
      closesDate: '2026-12-10',
      submittedDate: '2026-12-09',
    });
    expect(shouldSuggestCompletion(disc, [done, missed, second], now)).toBe(true);
  });

  it('nota final só quando todos os pesos têm nota', () => {
    expect(finalGradeOnCompletion([done])).toBe(80);
    const pending = makeAssessment({ disciplineId: 'd', weight: 30 });
    expect(finalGradeOnCompletion([done, pending])).toBeUndefined();
  });
});
