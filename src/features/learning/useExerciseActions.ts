import { useConfirm, useData, useToast } from '../../app/contexts';
import {
  newTrackExercise,
  nextExerciseNumber,
  withTopic,
  withoutTopic,
} from '../../domain/exercises';
import type { ExerciseDifficulty } from '../../domain/enums';
import { canMaster, newTopic, nextOrder } from '../../domain/learning';
import type { EntityPatch, Exercise, Topic } from '../../domain/types';

/**
 * Gravações de exercício em fila: cada uma lê a versão mais recente do banco, para dois
 * campos salvos quase juntos (enunciado e solução, por exemplo) não se apagarem.
 */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run);
  queue = next.catch(() => undefined);
  return next;
}

export interface QuickExerciseFields {
  title: string;
  difficulty: ExerciseDifficulty;
  statement?: string;
  topicIds?: string[];
}

type ExerciseChange = EntityPatch<Exercise> | ((current: Exercise) => EntityPatch<Exercise>);

/** Ações dos exercícios da trilha. */
export function useExerciseActions() {
  const { store } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  /**
   * Depois de mexer em exercícios, os tópicos ligados acompanham: fazer um exercício
   * tira o tópico do "Não iniciado"; se a regra do Dominado deixar de valer, volta para
   * Praticando.
   */
  const syncTopics = async (topicIds: readonly string[]) => {
    if (topicIds.length === 0) return;
    const all = await store.exercises.list();
    for (const id of new Set(topicIds)) {
      const topic = await store.topics.get(id);
      if (!topic) continue;
      const linked = all.filter((e) => e.topicIds.includes(id));
      const patch: EntityPatch<Topic> = {};
      if (topic.status === 'not_started' && linked.some((e) => e.solution?.trim() || e.solvedBy)) {
        patch.status = 'studying';
      }
      if (topic.status === 'mastered' && !canMaster(topic, all)) {
        patch.status = 'practicing';
        patch.masteredAt = undefined;
        toast(`${topic.title} voltou para Praticando: a regra do Dominado deixou de valer`);
      }
      if (Object.keys(patch).length > 0) await store.topics.update(id, patch);
    }
  };

  const createExercise = (trackId: string, fields: QuickExerciseFields) =>
    enqueue(async () => {
      const number = nextExerciseNumber(await store.exercises.list(), trackId);
      const created = await store.exercises.create(newTrackExercise(trackId, number, fields));
      await syncTopics(created.topicIds);
      return created;
    });

  const updateExercise = (id: string, change: ExerciseChange) =>
    enqueue(async () => {
      const current = await store.exercises.get(id);
      if (!current) return undefined;
      const patch = typeof change === 'function' ? change(current) : change;
      const saved = await store.exercises.update(id, patch);
      await syncTopics([...current.topicIds, ...saved.topicIds]);
      return saved;
    });

  const linkTopic = (exerciseId: string, topicId: string) =>
    updateExercise(exerciseId, (current) => ({ topicIds: withTopic(current.topicIds, topicId) }));

  const unlinkTopic = (exerciseId: string, topicId: string) =>
    updateExercise(exerciseId, (current) => ({
      topicIds: withoutTopic(current.topicIds, topicId),
    }));

  /** Cria um tópico só com o nome, no fim da trilha, e liga ao exercício. */
  const createTopicFor = async (exercise: Exercise, title: string) => {
    const own = (await store.topics.list()).filter((t) => t.trackId === exercise.trackId);
    const topic = await store.topics.create(newTopic(exercise.trackId, title, nextOrder(own)));
    await linkTopic(exercise.id, topic.id);
    toast(`Tópico criado: ${topic.title}`);
    return topic;
  };

  const removeExercise = async (exercise: Exercise) => {
    const filled =
      exercise.statement?.trim() || exercise.solution?.trim() || exercise.notes?.trim();
    const ok = await confirm({
      title: 'Excluir este exercício?',
      message: filled
        ? `${exercise.title}. O enunciado, a sua solução e as anotações dele serão apagados.`
        : `${exercise.title}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await enqueue(async () => {
      await store.exercises.remove(exercise.id);
      await syncTopics(exercise.topicIds);
    });
    toast('Exercício excluído');
    return true;
  };

  return {
    createExercise,
    updateExercise,
    linkTopic,
    unlinkTopic,
    createTopicFor,
    removeExercise,
  };
}
