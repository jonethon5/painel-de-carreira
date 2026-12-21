import { useConfirm, useData, useToast } from '../../app/contexts';
import { copyToClipboard } from '../../components/clipboard';
import { addDaysToLocalDate, formatDayMonth, toLocalDate } from '../../domain/dates';
import type { ReviewGrade, TopicStatus } from '../../domain/enums';
import { withoutTopic } from '../../domain/exercises';
import {
  newTopic,
  nextOrder,
  orderedTracks,
  openStudyTask,
  topicEditPatch,
  topicStatusPatch,
} from '../../domain/learning';
import {
  firstReviewPatch,
  isTopicReviewTask,
  reviewOutcome,
  reviewTaskPlan,
} from '../../domain/review';
import { taskStatusPatch } from '../../domain/tasks';
import { detachTrackTerms } from '../../domain/terms';
import type { EntityPatch, MistakeFields, Topic, Track, TrackFields } from '../../domain/types';

/** Mudanças na ordem das trilhas em fila: cada uma parte da ordem deixada pela anterior. */
let trackOrderQueue: Promise<unknown> = Promise.resolve();

/** Acertos das tarefas de revisão em fila, para duas mudanças seguidas não duplicarem tarefa. */
let reviewTaskQueue: Promise<unknown> = Promise.resolve();

/** Ações do Aprendizado usadas pelas várias telas. */
export function useLearningActions() {
  const { store, topics, exercises, tasks, materials, terms } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  /**
   * Deixa Tarefas de acordo com as revisões: uma tarefa "Revisar: <tópico>" aberta, na data
   * da revisão, para cada tópico na fila; nenhuma para Dominado, sem revisão ou excluído.
   */
  const syncReviewTasks = () => {
    const run = reviewTaskQueue.then(async () => {
      const plan = reviewTaskPlan(
        await store.topics.list(),
        await store.tasks.list(),
        await store.tracks.list(),
      );
      for (const id of plan.remove) await store.tasks.remove(id);
      for (const { id, patch } of plan.update) await store.tasks.update(id, patch);
      for (const task of plan.create) await store.tasks.create(task);
    });
    reviewTaskQueue = run.catch(() => undefined);
    return run;
  };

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
    const ownExercises = exercises.filter((e) => e.trackId === track.id);
    const ownTerms = terms.filter((t) => t.trackId === track.id).length;
    const parts = [
      own.length > 0 && `os ${own.length} tópicos`,
      ownExercises.length > 0 &&
        (ownExercises.length === 1 ? 'o exercício' : `os ${ownExercises.length} exercícios`),
      pdfs.length > 0 &&
        (pdfs.length === 1 ? 'o PDF guardado' : `os ${pdfs.length} PDFs guardados`),
    ].filter(Boolean);
    const ok = await confirm({
      title: 'Excluir trilha?',
      message:
        (parts.length > 0
          ? `${track.name} e ${parts.join(' e ')} dela serão excluídos. Isso não pode ser desfeito.`
          : `${track.name}. Isso não pode ser desfeito.`) +
        (ownTerms > 0
          ? ` ${ownTerms === 1 ? 'O termo dela continua' : `Os ${ownTerms} termos dela continuam`} no glossário, como ${ownTerms === 1 ? 'geral' : 'gerais'}.`
          : ''),
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const topic of own) await store.topics.remove(topic.id);
    for (const exercise of ownExercises) await store.exercises.remove(exercise.id);
    for (const material of pdfs) await store.materials.remove(material.id);
    const detached = detachTrackTerms(await store.terms.list(), track, {
      topicIds: own.map((t) => t.id),
      exerciseIds: ownExercises.map((e) => e.id),
    });
    for (const { id, patch } of detached) await store.terms.update(id, patch);
    await store.tracks.remove(track.id);
    await syncReviewTasks();
    toast('Trilha excluída');
    return true;
  };

  const createTopic = async (track: Track, title: string) => {
    const own = topics.filter((t) => t.trackId === track.id);
    return store.topics.create(newTopic(track.id, title, nextOrder(own)));
  };

  /** Salva campos do tópico aplicando as regras (status, agenda de revisão). */
  const updateTopic = async (topic: Topic, changes: EntityPatch<Topic>) => {
    const patch = topicEditPatch(topic, changes, toLocalDate(new Date()), exercises);
    const saved = await store.topics.update(topic.id, patch);
    if (saved.reviewDue !== topic.reviewDue || saved.status !== topic.status) {
      await syncReviewTasks();
    }
    if (topic.status === 'mastered' && saved.status !== 'mastered') {
      toast('Voltou para Praticando: a regra do Dominado deixou de valer');
    } else if (!topic.reviewDue && saved.reviewDue) {
      toast(`Primeira revisão agendada para ${formatDayMonth(saved.reviewDue)}`);
    }
    return saved;
  };

  const setTopicStatus = async (topic: Topic, next: TopicStatus) => {
    const patch = topicStatusPatch(topic, next, new Date(), exercises);
    if (!patch) {
      toast('Para marcar como Dominado, explique sem olhar e resolva um exercício sem ajuda');
      return;
    }
    await store.topics.update(topic.id, patch);
    await syncReviewTasks();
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
    const linked = exercises.filter((e) => e.topicIds.includes(topic.id));
    const ok = await confirm({
      title: 'Excluir tópico?',
      message:
        `${topic.title}. Isso não pode ser desfeito.` +
        (pdfs.length > 0 ? ' Os PDFs dele continuam nos materiais da trilha.' : '') +
        (linked.length > 0 ? ' Os exercícios que usaram ele continuam na trilha.' : ''),
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const material of pdfs) await store.materials.update(material.id, { topicId: undefined });
    for (const exercise of linked) {
      await store.exercises.update(exercise.id, {
        topicIds: withoutTopic(exercise.topicIds, topic.id),
      });
    }
    await store.topics.remove(topic.id);
    await syncReviewTasks();
    toast('Tópico excluído');
    return true;
  };

  /** Dá a nota da revisão: conclui a tarefa de hoje e cria a próxima na nova data. */
  const review = async (topic: Topic, grade: ReviewGrade) => {
    const now = new Date();
    const open = (await store.tasks.list()).filter(
      (t) => isTopicReviewTask(t) && t.topicId === topic.id && t.status !== 'done',
    );
    for (const task of open) await store.tasks.update(task.id, taskStatusPatch(task, 'done', now));
    const current = (await store.topics.get(topic.id)) ?? topic;
    const saved = await store.topics.update(
      topic.id,
      reviewOutcome(current, grade, toLocalDate(now), now),
    );
    await syncReviewTasks();
    return saved;
  };

  /**
   * "Revisar os tópicos em N dias" (no exercício): marca a primeira revisão de cada tópico.
   * Se um tópico já tem revisão antes, fica a mais próxima; Dominado fica de fora.
   */
  const scheduleTopicsReview = async (topicIds: readonly string[], days: number) => {
    const date = addDaysToLocalDate(toLocalDate(new Date()), days);
    let changed = 0;
    let kept = 0;
    let mastered = 0;
    for (const id of topicIds) {
      const topic = await store.topics.get(id);
      if (!topic) continue;
      if (topic.status === 'mastered') {
        mastered += 1;
        continue;
      }
      const patch = firstReviewPatch(topic, date);
      if (patch) {
        await store.topics.update(id, patch);
        changed += 1;
      } else kept += 1;
    }
    await syncReviewTasks();
    const parts = [
      changed > 0 &&
        `${changed === 1 ? 'Revisão marcada' : `${changed} revisões marcadas`} para ${formatDayMonth(date)}`,
      kept > 0 && `${kept === 1 ? '1 tópico já tinha' : `${kept} tópicos já tinham`} uma antes`,
      mastered > 0 && `${mastered === 1 ? '1 Dominado' : `${mastered} Dominados`} sem revisão`,
    ].filter(Boolean);
    toast(parts.join(' · ') || 'Nenhum tópico para revisar');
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
    await syncReviewTasks();
    toast(date ? `Revisão marcada para ${formatDayMonth(date)}` : 'Revisões pausadas');
  };

  /** Grava a nova ordem depois de arrastar. */
  /**
   * Nova ordem das trilhas (posição 1 = mais importante na Revisão de hoje). Regrava 0, 1, 2…
   * só nas que mudaram; vale no próximo carregamento da revisão.
   */
  const reorderTracks = (orderedIds: string[]) => {
    const run = trackOrderQueue.then(async () => {
      const current = new Map((await store.tracks.list()).map((t) => [t.id, t.order]));
      for (const [order, id] of orderedIds.entries()) {
        if (current.has(id) && current.get(id) !== order) await store.tracks.update(id, { order });
      }
    });
    trackOrderQueue = run.catch(() => undefined);
    return run;
  };

  /** Subir (-1) ou descer (+1) uma posição, para teclado e celular. Lê a ordem atual. */
  const moveTrack = (track: Track, direction: -1 | 1) => {
    const run = trackOrderQueue.then(async () => {
      const ids = orderedTracks(await store.tracks.list()).map((t) => t.id);
      const from = ids.indexOf(track.id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= ids.length) return;
      [ids[from], ids[to]] = [ids[to] ?? track.id, track.id];
      for (const [order, id] of ids.entries()) {
        const current = (await store.tracks.get(id))?.order;
        if (current !== order) await store.tracks.update(id, { order });
      }
    });
    trackOrderQueue = run.catch(() => undefined);
    return run;
  };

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
    scheduleTopicsReview,
    syncReviewTasks,
    planStudy,
    setReviewDate,
    reorderTopics,
    reorderTracks,
    moveTrack,
    saveMistake,
    removeMistake,
    copyPrompt,
    topicTasks,
    studyTask,
  };
}
