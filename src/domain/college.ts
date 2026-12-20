import { deadlineInstant, parseLocalDate, toLocalDate } from './dates';
import { assessmentFieldsSchema, disciplineFieldsSchema } from './schemas';
import type { DisciplineStatus } from './enums';
import type { Assessment, Discipline } from './types';

const DAY_MS = 86_400_000;

/** Situação de uma avaliação ou trabalho, tirada das datas e da entrega. */
export type AssessmentState = 'submitted' | 'upcoming' | 'open' | 'expired' | 'undated';

export const ASSESSMENT_STATE_LABELS: Record<AssessmentState, string> = {
  submitted: 'Entregue',
  upcoming: 'Aguardando início',
  open: 'Aberta',
  expired: 'Expirada',
  undated: 'Sem data',
};

/** Instante em que abre (início do dia sem hora). */
export function opensAt(item: Pick<Assessment, 'opensDate' | 'opensTime'>): Date | undefined {
  if (!item.opensDate) return undefined;
  if (!item.opensTime) return parseLocalDate(item.opensDate);
  return deadlineInstant(item.opensDate, item.opensTime);
}

/** Instante em que fecha (fim do dia sem hora). */
export function closesAt(item: Pick<Assessment, 'closesDate' | 'closesTime'>): Date | undefined {
  return item.closesDate ? deadlineInstant(item.closesDate, item.closesTime) : undefined;
}

export function assessmentState(item: Assessment, now: Date): AssessmentState {
  if (item.submittedDate) return 'submitted';
  const opens = opensAt(item);
  const closes = closesAt(item);
  if (opens && now < opens) return 'upcoming';
  if (closes) return now > closes ? 'expired' : 'open';
  return opens ? 'open' : 'undated';
}

/**
 * Conta para você? Trabalhos e a chamada regular sempre contam. 2ª chamada,
 * exame e recuperação só quando você marca que vai fazer.
 */
export function isRequired(item: Assessment): boolean {
  if (item.kind === 'assignment') return true;
  return item.call === undefined || item.call === 'regular' || item.willTake === true;
}

/** Ainda precisa ser feita: conta, não foi entregue e não expirou. */
export function isPending(item: Assessment, now: Date): boolean {
  if (!isRequired(item)) return false;
  const state = assessmentState(item, now);
  return state !== 'submitted' && state !== 'expired';
}

/** Cor do prazo: vermelho (menos de 3 dias), amarelo (menos de 10) ou verde. */
export type DeadlineTone = 'critical' | 'warning' | 'ok';

export function deadlineTone(closes: Date, now: Date): DeadlineTone {
  const days = (closes.getTime() - now.getTime()) / DAY_MS;
  if (days < 3) return 'critical';
  if (days < 10) return 'warning';
  return 'ok';
}

/** "fecha hoje às 22:00", "fecha amanhã", "faltam 12 dias", "fechou em 30/11". */
export function timeLeftLabel(item: Assessment, now: Date): string {
  const closes = closesAt(item);
  if (!closes || !item.closesDate) return 'sem data de fechamento';
  const today = toLocalDate(now);
  const hour = item.closesTime ? ` às ${item.closesTime}` : '';
  if (closes < now) return `fechou em ${formatShort(item.closesDate)}`;
  if (item.closesDate === today) return `fecha hoje${hour}`;
  const days = Math.round(
    (parseLocalDate(item.closesDate).getTime() - parseLocalDate(today).getTime()) / DAY_MS,
  );
  if (days === 1) return `fecha amanhã${hour}`;
  return `faltam ${days} dias`;
}

function formatShort(localDate: string): string {
  return `${localDate.slice(8, 10)}/${localDate.slice(5, 7)}`;
}

export interface DisciplineGrade {
  /** Média ponderada das notas já lançadas (0 a 100), ou `null` sem nenhuma nota. */
  average: number | null;
  /** Soma dos pesos das notas já lançadas. */
  gradedWeight: number;
  /** Soma dos pesos de tudo que conta. */
  totalWeight: number;
}

export function disciplineGrade(assessments: Assessment[]): DisciplineGrade {
  const counted = assessments.filter(isRequired);
  const graded = counted.filter((a) => a.grade !== undefined);
  const totalWeight = sum(counted.map((a) => a.weight ?? 0));
  const gradedWeight = sum(graded.map((a) => a.weight ?? 0));
  if (graded.length === 0) return { average: null, gradedWeight, totalWeight };
  const average =
    gradedWeight > 0
      ? sum(graded.map((a) => (a.grade ?? 0) * (a.weight ?? 0))) / gradedWeight
      : sum(graded.map((a) => a.grade ?? 0)) / graded.length;
  return { average: Math.round(average * 10) / 10, gradedWeight, totalWeight };
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

/** Disciplinas que estão rolando agora. */
export function isActiveDiscipline(discipline: Pick<Discipline, 'status'>): boolean {
  return discipline.status === 'in_progress' || discipline.status === 'extended';
}

export interface AgendaEntry {
  assessment: Assessment;
  discipline: Discipline;
  state: AssessmentState;
  closes?: Date;
}

/**
 * O que fazer agora: pendências das disciplinas que não estão concluídas,
 * da que fecha primeiro para a última (sem data no fim).
 */
export function collegeAgenda(
  disciplines: Discipline[],
  assessments: Assessment[],
  now: Date,
): AgendaEntry[] {
  const byId = new Map(disciplines.filter((d) => d.status !== 'done').map((d) => [d.id, d]));
  const entries: AgendaEntry[] = [];
  for (const assessment of assessments) {
    const discipline = byId.get(assessment.disciplineId);
    if (!discipline || !isPending(assessment, now)) continue;
    entries.push({
      assessment,
      discipline,
      state: assessmentState(assessment, now),
      closes: closesAt(assessment),
    });
  }
  return entries.sort(
    (a, b) =>
      (a.closes?.getTime() ?? Number.POSITIVE_INFINITY) -
      (b.closes?.getTime() ?? Number.POSITIVE_INFINITY),
  );
}

/** Pendências de uma disciplina. */
export function pendingCount(disciplineId: string, assessments: Assessment[], now: Date): number {
  return assessments.filter((a) => a.disciplineId === disciplineId && isPending(a, now)).length;
}

/** Próximo prazo em aberto de uma disciplina. */
export function nextDeadline(
  disciplineId: string,
  assessments: Assessment[],
  now: Date,
): Assessment | undefined {
  let next: { assessment: Assessment; closes: Date } | undefined;
  for (const assessment of assessments) {
    if (assessment.disciplineId !== disciplineId || !isPending(assessment, now)) continue;
    const closes = closesAt(assessment);
    if (closes && (!next || closes < next.closes)) next = { assessment, closes };
  }
  return next?.assessment;
}

export type CourseProgress = Record<DisciplineStatus, number> & { total: number };

export function courseProgress(disciplines: Discipline[]): CourseProgress {
  const progress: CourseProgress = { in_progress: 0, extended: 0, upcoming: 0, done: 0, total: 0 };
  for (const discipline of disciplines) {
    progress[discipline.status] += 1;
    progress.total += 1;
  }
  return progress;
}

/** Ordem das disciplinas na tela: em andamento, estendidas, futuras, concluídas; depois por nome. */
export function sortDisciplines(disciplines: Discipline[]): Discipline[] {
  const order: Record<DisciplineStatus, number> = {
    in_progress: 0,
    extended: 1,
    upcoming: 2,
    done: 3,
  };
  return [...disciplines].sort(
    (a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name, 'pt-BR'),
  );
}

/** Validação do formulário da disciplina. */
export const disciplineFormSchema = disciplineFieldsSchema.superRefine((value, ctx) => {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'O fim vem antes do início' });
  }
});

/** Validação do formulário de avaliação ou trabalho. */
export const assessmentFormSchema = assessmentFieldsSchema.superRefine((value, ctx) => {
  if (value.opensTime && !value.opensDate) {
    ctx.addIssue({ code: 'custom', path: ['opensDate'], message: 'Informe a data de abertura' });
  }
  if (value.closesTime && !value.closesDate) {
    ctx.addIssue({ code: 'custom', path: ['closesDate'], message: 'Informe a data de fechamento' });
  }
  if (value.opensDate && value.closesDate) {
    const opens = opensAt(value);
    const closes = closesAt(value);
    if (opens && closes && closes < opens) {
      ctx.addIssue({
        code: 'custom',
        path: ['closesDate'],
        message: 'O fechamento vem antes da abertura',
      });
    }
  }
  if (value.grade !== undefined && !value.submittedDate) {
    ctx.addIssue({
      code: 'custom',
      path: ['submittedDate'],
      message: 'Para lançar a nota, informe quando entregou',
    });
  }
});

/** Ordem na tabela: pela data de fechamento (ou abertura), sem data no fim. */
export function sortAssessments(items: Assessment[]): Assessment[] {
  const key = (a: Assessment) => a.closesDate ?? a.opensDate ?? '9999-12-31';
  return [...items].sort(
    (a, b) => key(a).localeCompare(key(b)) || a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * A disciplina acabou e não sobrou nada: hora de marcar como Concluída?
 * Pede que o período tenha terminado (ou, sem data de fim, que tudo tenha sido
 * entregue) e que nada que conta tenha expirado sem entrega.
 */
export function shouldSuggestCompletion(
  discipline: Discipline,
  assessments: Assessment[],
  now: Date,
): boolean {
  if (!isActiveDiscipline(discipline)) return false;
  const required = assessments.filter((a) => a.disciplineId === discipline.id && isRequired(a));
  // Fez 2ª chamada, exame ou recuperação: a regular perdida não segura mais a disciplina.
  const recovered = required.some(
    (a) => a.kind === 'exam' && a.call !== undefined && a.call !== 'regular' && a.submittedDate,
  );
  const blocking = required.filter((a) => {
    const state = assessmentState(a, now);
    if (state === 'submitted') return false;
    return !(recovered && state === 'expired' && a.kind === 'exam');
  });
  if (blocking.length > 0) return false;
  if (discipline.endDate) return discipline.endDate < toLocalDate(now);
  return required.length > 0;
}

/** Nota final para gravar ao concluir: a média, se todos os pesos já têm nota. */
export function finalGradeOnCompletion(assessments: Assessment[]): number | undefined {
  const grade = disciplineGrade(assessments);
  if (grade.average === null || grade.totalWeight === 0) return undefined;
  return grade.gradedWeight === grade.totalWeight ? grade.average : undefined;
}
