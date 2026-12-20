import { closesAt, disciplineGrade, isActiveDiscipline, isPending } from './college';
import type { Period } from './dashboard';
import { lessonsEngagement } from './lessons';
import type { Assessment, Discipline, Topic } from './types';

/** A faculdade num relance, para o Início. */
export interface CollegeSnapshot {
  /** Disciplinas em andamento (inclusive prazo estendido). */
  active: number;
  /** Avaliações e trabalhos que ainda precisam ser feitos. */
  pending: number;
  /** O próximo prazo em aberto. */
  next?: { assessment: Assessment; discipline: Discipline; closes: Date };
  /** Média das médias parciais das disciplinas em andamento. */
  average: number | null;
  /** Média do progresso das aulas das disciplinas em andamento. */
  engagement: number | null;
}

export function collegeSnapshot(
  disciplines: Discipline[],
  assessments: Assessment[],
  now: Date,
): CollegeSnapshot {
  const active = disciplines.filter(isActiveDiscipline);
  const byId = new Map(active.map((d) => [d.id, d]));
  let pending = 0;
  let next: CollegeSnapshot['next'];
  for (const assessment of assessments) {
    const discipline = byId.get(assessment.disciplineId);
    if (!discipline || !isPending(assessment, now)) continue;
    pending += 1;
    const closes = closesAt(assessment);
    if (closes && (!next || closes < next.closes)) next = { assessment, discipline, closes };
  }
  const averages = active
    .map((d) => disciplineGrade(assessments.filter((a) => a.disciplineId === d.id)).average)
    .filter((v): v is number => v !== null);
  const engagements = active
    .map((d) => lessonsEngagement(d.lessons))
    .filter((v): v is number => v !== null);
  return {
    active: active.length,
    pending,
    next,
    average: mean(averages),
    engagement: engagements.length ? Math.round(mean(engagements) ?? 0) : null,
  };
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}

/** Entregas da faculdade (provas feitas e trabalhos entregues) dentro do período. */
export function submissionsInPeriod(assessments: Assessment[], period: Period): number {
  return assessments.filter(
    (a) =>
      a.submittedDate !== undefined &&
      a.submittedDate >= period.start &&
      a.submittedDate <= period.end,
  ).length;
}

export interface LearningSnapshot {
  topics: number;
  mastered: number;
  studying: number;
  /** % de tópicos dominados. */
  percent: number;
}

export function learningSnapshot(topics: Topic[]): LearningSnapshot {
  const mastered = topics.filter((t) => t.status === 'mastered').length;
  const studying = topics.filter(
    (t) => t.status === 'studying' || t.status === 'practicing',
  ).length;
  return {
    topics: topics.length,
    mastered,
    studying,
    percent: topics.length ? Math.round((mastered / topics.length) * 100) : 0,
  };
}
