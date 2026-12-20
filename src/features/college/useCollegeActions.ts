import { useConfirm, useData, useToast } from '../../app/contexts';
import type {
  Assessment,
  AssessmentFields,
  College,
  Discipline,
  DisciplineFields,
} from '../../domain/types';

/** Ações da aba Faculdade: disciplinas, avaliações, trabalhos e dados do curso. */
export function useCollegeActions() {
  const { store, assessments } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  const saveDiscipline = async (current: Discipline | undefined, fields: DisciplineFields) => {
    if (current) {
      await store.disciplines.update(current.id, fields);
      toast('Disciplina salva');
      return current.id;
    }
    const created = await store.disciplines.create(fields);
    toast('Disciplina criada');
    return created.id;
  };

  /** Exclui a disciplina e, junto, as avaliações e trabalhos dela. */
  const removeDiscipline = async (discipline: Discipline) => {
    const own = assessments.filter((a) => a.disciplineId === discipline.id);
    const ok = await confirm({
      title: 'Excluir disciplina?',
      message:
        own.length > 0
          ? `${discipline.name} e ${own.length === 1 ? 'a avaliação ou trabalho dela' : `as ${own.length} avaliações e trabalhos dela`}. Isso não pode ser desfeito.`
          : `${discipline.name}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const item of own) await store.assessments.remove(item.id);
    await store.disciplines.remove(discipline.id);
    toast('Disciplina excluída');
    return true;
  };

  const saveAssessment = async (current: Assessment | undefined, fields: AssessmentFields) => {
    const label = fields.kind === 'exam' ? 'Avaliação' : 'Trabalho';
    if (current) {
      await store.assessments.update(current.id, fields);
      toast(`${label} salv${fields.kind === 'exam' ? 'a' : 'o'}`);
      return;
    }
    await store.assessments.create(fields);
    toast(`${label} criad${fields.kind === 'exam' ? 'a' : 'o'}`);
  };

  const removeAssessment = async (item: Assessment) => {
    const ok = await confirm({
      title: item.kind === 'exam' ? 'Excluir avaliação?' : 'Excluir trabalho?',
      message: `${item.title}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await store.assessments.remove(item.id);
    toast(item.kind === 'exam' ? 'Avaliação excluída' : 'Trabalho excluído');
    return true;
  };

  /** Marca como entregue, com a nota se já saiu. */
  const markSubmitted = async (item: Assessment, submittedDate: string, grade?: number) => {
    await store.assessments.update(item.id, { submittedDate, grade });
    toast(item.kind === 'exam' ? 'Marcada como feita' : 'Marcado como entregue');
  };

  const undoSubmitted = async (item: Assessment) => {
    await store.assessments.update(item.id, { submittedDate: undefined, grade: undefined });
    toast('Entrega desfeita');
  };

  const saveCollege = async (college: College) => {
    await store.settings.update({ college });
    toast('Curso salvo');
  };

  return {
    saveDiscipline,
    removeDiscipline,
    saveAssessment,
    removeAssessment,
    markSubmitted,
    undoSubmitted,
    saveCollege,
  };
}
