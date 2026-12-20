import { useConfirm, useData, useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import type { TopicStatus } from '../../domain/enums';
import { exercisesPatch, newExercise, topicExercises } from '../../domain/exercises';
import {
  newTopic,
  nextOrder,
  openStudyTask,
  reviewOutcome,
  topicEditPatch,
  topicStatusPatch,
} from '../../domain/learning';
import { MAX_TOPIC_EXERCISES } from '../../domain/schemas';
import type {
  EntityPatch,
  MistakeFields,
  Topic,
  TopicExercise,
  Track,
  TrackFields,
} from '../../domain/types';

/**
 * Gravações da lista de exercícios em fila: cada uma lê o tópico mais recente do banco,
 * para dois campos salvos quase juntos (enunciado e solução, por exemplo) não se apagarem.
 */
let exerciseQueue: Promise<unknown> = Promise.resolve();

/** Ações do Aprendizado usadas pelas várias telas. */
export function useLearningActions() {
  const { store, topics, tasks, materials } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  const createTrack = async (fields: TrackFields, order: number) => {
    const track = await store.tracks.create({ ...fields, order });
    toast('Trilha criada');
    return track;
  };

  const updateTrack = async (track: Track, fields: TrackFields) => {
    await store.tracks.update(track.id, fields);
    toast('Trilha salva');
  };

  const removeTrack = async (track: Track) => {
    const own = topics.filter((t) => t.trackId === track.id);
    const pdfs = materials.filter((m) => m.trackId === track.id);
    const parts = [
      own.length > 0 && `os ${own.length} tópicos`,
      pdfs.length > 0 &&
        (pdfs.length === 1 ? 'o PDF guardado' : `os ${pdfs.length} PDFs guardados`),
    ].filter(Boolean);
    const ok = await confirm({
      title: 'Excluir trilha?',
      message:
        parts.length > 0
          ? `${track.name} e ${parts.join(' e ')} dela serão excluídos. Isso não pode ser desfeito.`
          : `${track.name}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const topic of own) await store.topics.remove(topic.id);
    for (const material of pdfs) await store.materials.remove(material.id);
    await store.tracks.remove(track.id);
    toast('Trilha excluída');
    return true;
  };

  const createTopic = async (track: Track, title: string) => {
    const own = topics.filter((t) => t.trackId === track.id);
    return store.topics.create(newTopic(track.id, title, nextOrder(own)));
  };

  /** Salva campos do tópico aplicando as regras (status, agenda de revisão). */
  const updateTopic = async (topic: Topic, changes: EntityPatch<Topic>) => {
    const patch = topicEditPatch(topic, changes, toLocalDate(new Date()));
    const saved = await store.topics.update(topic.id, patch);
    if (topic.status === 'mastered' && saved.status !== 'mastered') {
      toast('Voltou para Praticando: a regra do Dominado deixou de valer');
    } else if (!topic.reviewDue && saved.reviewDue) {
      toast(`Primeira revisão agendada para ${formatDayMonth(saved.reviewDue)}`);
    }
    return saved;
  };

  const setTopicStatus = async (topic: Topic, next: TopicStatus) => {
    const patch = topicStatusPatch(topic, next, new Date());
    if (!patch) {
      toast('Para marcar como Dominado, explique sem olhar e resolva um exercício sem ajuda');
      return;
    }
    await store.topics.update(topic.id, patch);
  };

  const moveTopic = async (topic: Topic, direction: -1 | 1) => {
    const siblings = topics
      .filter((t) => t.trackId === topic.trackId)
      .sort((a, b) => a.order - b.order);
    const index = siblings.findIndex((t) => t.id === topic.id);
    const other = siblings[index + direction];
    if (!other) return;
    await store.topics.update(topic.id, { order: other.order });
    await store.topics.update(other.id, { order: topic.order });
  };

  const removeTopic = async (topic: Topic) => {
    const pdfs = materials.filter((m) => m.topicId === topic.id);
    const ok = await confirm({
      title: 'Excluir tópico?',
      message:
        `${topic.title}. Isso não pode ser desfeito.` +
        (pdfs.length > 0 ? ' Os PDFs dele continuam nos materiais da trilha.' : ''),
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const material of pdfs) await store.materials.update(material.id, { topicId: undefined });
    await store.topics.remove(topic.id);
    toast('Tópico excluído');
    return true;
  };

  const review = async (topic: Topic, remembered: boolean) => {
    const now = new Date();
    await store.topics.update(topic.id, reviewOutcome(topic, remembered, toLocalDate(now), now));
  };

  /**
   * "Estudar em": cria a tarefa de estudo em Tarefas ou muda a data da que já existe.
   * Sem data, a tarefa continua em Tarefas, só que sem prazo.
   */
  const planStudy = async (topic: Topic, track: Track | undefined, date: string | undefined) => {
    const existing = openStudyTask(topic, tasks);
    if (existing) {
      await store.tasks.update(existing.id, {
        dueDate: date,
        dueTime: date ? existing.dueTime : undefined,
      });
    } else if (date) {
      await store.tasks.create({
        title: `Estudar: ${topic.title}`,
        category: 'study',
        status: 'todo',
        dueDate: date,
        tags: track ? [track.name] : [],
        recurrence: 'none',
        topicId: topic.id,
      });
    }
    if (topic.status === 'not_started' && date) {
      // Planejar já conta como começar a estudar.
      await store.topics.update(topic.id, { status: 'studying' });
    }
    toast(date ? `Em Tarefas para ${formatDayMonth(date)}` : 'Tarefa sem data');
  };

  /** Muda à mão a data da próxima revisão (ou começa as revisões antes da explicação). */
  const setReviewDate = async (topic: Topic, date: string | undefined) => {
    await store.topics.update(topic.id, {
      reviewDue: date,
      reviewStep: date ? topic.reviewStep : 0,
    });
    toast(date ? `Revisão marcada para ${formatDayMonth(date)}` : 'Revisões pausadas');
  };

  /** Grava a nova ordem depois de arrastar. */
  const reorderTopics = async (orderedIds: string[]) => {
    const current = new Map(topics.map((t) => [t.id, t.order]));
    for (const [order, id] of orderedIds.entries()) {
      if (current.get(id) !== order) await store.topics.update(id, { order });
    }
  };

  const saveMistake = async (id: string | undefined, fields: MistakeFields) => {
    if (id) await store.mistakes.update(id, fields);
    else await store.mistakes.create(fields);
    toast(id ? 'Erro salvo' : 'Erro registrado no diário');
  };

  const removeMistake = async (id: string, title: string) => {
    const ok = await confirm({
      title: 'Excluir do diário?',
      message: `${title}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    await store.mistakes.remove(id);
    toast('Erro excluído');
    return true;
  };

  const copyPrompt = async (text: string) => {
    const ok = await copyToClipboard(text);
    toast(ok ? 'Pedido copiado. Cole no Claude.' : 'Não foi possível copiar');
  };

  /** Muda a lista de exercícios do tópico a partir da versão mais recente dele. */
  const changeExercises = (
    topicId: string,
    change: (list: TopicExercise[], topic: Topic) => TopicExercise[],
  ): Promise<Topic | undefined> => {
    const run = exerciseQueue.then(async () => {
      const current = await store.topics.get(topicId);
      if (!current) return undefined;
      const list = change(topicExercises(current), current);
      return updateTopic(current, exercisesPatch(list));
    });
    exerciseQueue = run.catch(() => undefined);
    return run;
  };

  /** Cria um exercício vazio no fim da lista e devolve o id. */
  const addExercise = async (topicId: string): Promise<string | undefined> => {
    const created = newExercise(new Date());
    let full = false;
    await changeExercises(topicId, (list) => {
      full = list.length >= MAX_TOPIC_EXERCISES;
      return full ? list : [...list, created];
    });
    if (full) {
      toast(`Este tópico já tem ${MAX_TOPIC_EXERCISES} exercícios`);
      return undefined;
    }
    return created.id;
  };

  const topicTasks = (topic: Topic) => tasks.filter((t) => t.topicId === topic.id);
  const studyTask = (topic: Topic) => openStudyTask(topic, tasks);

  return {
    createTrack,
    updateTrack,
    removeTrack,
    createTopic,
    updateTopic,
    setTopicStatus,
    moveTopic,
    removeTopic,
    review,
    planStudy,
    setReviewDate,
    reorderTopics,
    saveMistake,
    removeMistake,
    copyPrompt,
    changeExercises,
    addExercise,
    topicTasks,
    studyTask,
  };
}
