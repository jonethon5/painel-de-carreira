import { useDeferredValue } from 'react';
import { useData } from '../../app/contexts';
import { bestResumeFor, resumeMatch, type ResumeMatchReport } from '../../domain/resumeMatch';
import type { Resume } from '../../domain/types';
import { useResumeTextBackfill } from './useResumeTextBackfill';

export interface ResumeMatchState {
  /** Descrição da vaga já "assentada" (a comparação roda depois da digitação). */
  jobDescription: string;
  /** Há texto digitado na descrição. */
  hasDescription: boolean;
  /** Versão escolhida para a vaga. */
  selected: Resume | undefined;
  /** Versão comparada: a escolhida, se tem texto; senão a que mais combina. */
  compared: Resume | undefined;
  /** Versão com texto que combina mais que a comparada. */
  better: { resume: Resume; score: number } | undefined;
  report: ResumeMatchReport | null;
  /** Percentual da nota, ou null quando a vaga não tem itens conhecidos. */
  score: number | null;
  /** Lendo o texto de currículos enviados antes. */
  reading: boolean;
  /** Há algum currículo enviado. */
  hasResumes: boolean;
}

/** Compara a descrição da vaga com o currículo escolhido (ou o que mais combina). */
export function useResumeMatch(typedDescription: string, resumeId: string): ResumeMatchState {
  const { resumes } = useData();
  const reading = useResumeTextBackfill();
  const jobDescription = useDeferredValue(typedDescription);

  const selected = resumes.find((r) => r.id === resumeId);
  const withText = resumes.filter((r) => r.text?.trim());
  const best = bestResumeFor(jobDescription, withText);
  const compared = selected?.text?.trim() ? selected : (best?.resume ?? withText[0]);
  const report =
    compared?.text && jobDescription.trim() ? resumeMatch(jobDescription, compared.text) : null;
  const score = report?.percentual ?? null;
  const better =
    compared && best && best.resume.id !== compared.id && best.score > (score ?? 0)
      ? best
      : undefined;

  return {
    jobDescription,
    hasDescription: typedDescription.trim() !== '',
    selected,
    compared,
    better,
    report,
    score,
    reading,
    hasResumes: resumes.length > 0,
  };
}
