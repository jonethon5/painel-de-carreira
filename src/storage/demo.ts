import type { DemoPlan } from '../domain/demo';
import { reviewTaskPlan } from '../domain/review';
import type { DataStore } from './types';

/** Grava os dados de demonstração, ligando trilhas, tópicos e tarefas pelos ids gerados. */
export async function loadDemoData(store: DataStore, plan: DemoPlan): Promise<void> {
  const trackIds = new Map<string, string>();
  const topicIds = new Map<string, string>();
  const idOf = (map: Map<string, string>, key: string | undefined) =>
    key === undefined ? undefined : map.get(key);

  for (const app of plan.applications) await store.applications.create(app);
  for (const { key, data } of plan.tracks) {
    trackIds.set(key, (await store.tracks.create(data)).id);
  }
  for (const { key, trackKey, data } of plan.topics) {
    const trackId = trackIds.get(trackKey);
    if (!trackId) throw new Error(`Trilha de exemplo inexistente: ${trackKey}`);
    topicIds.set(key, (await store.topics.create({ ...data, trackId })).id);
  }
  for (const { trackKey, topicKeys, data } of plan.exercises) {
    const trackId = trackIds.get(trackKey);
    if (!trackId) throw new Error(`Trilha de exemplo inexistente: ${trackKey}`);
    const ids = topicKeys.flatMap((key) => idOf(topicIds, key) ?? []);
    await store.exercises.create({ ...data, trackId, topicIds: ids });
  }
  for (const { topicKey, data } of plan.tasks) {
    await store.tasks.create({ ...data, topicId: idOf(topicIds, topicKey) });
  }
  for (const { trackKey, topicKey, data } of plan.mistakes) {
    await store.mistakes.create({
      ...data,
      trackId: idOf(trackIds, trackKey),
      topicId: idOf(topicIds, topicKey),
    });
  }
  for (const { trackKey, data } of plan.gaps) {
    await store.gaps.create({ ...data, trackId: idOf(trackIds, trackKey) });
  }
  const termIds = new Map<string, string>();
  for (const { key, trackKey, topicKeys = [], data } of plan.terms) {
    const ids = topicKeys.flatMap((k) => idOf(topicIds, k) ?? []);
    const trackId = trackKey ? idOf(trackIds, trackKey) : undefined;
    termIds.set(key, (await store.terms.create({ ...data, trackId, topicIds: ids })).id);
  }
  for (const { key, relatedKeys = [] } of plan.terms) {
    const id = termIds.get(key);
    const related = relatedKeys.flatMap((k) => idOf(termIds, k) ?? []);
    if (id && related.length > 0) await store.terms.update(id, { relatedTermIds: related });
  }
  // Tópicos de exemplo com revisão marcada ganham a tarefa "Revisar:".
  const reviews = reviewTaskPlan(
    await store.topics.list(),
    await store.tasks.list(),
    await store.tracks.list(),
  );
  for (const task of reviews.create) await store.tasks.create(task);
  const disciplineIds = new Map<string, string>();
  for (const { key, data } of plan.disciplines) {
    disciplineIds.set(key, (await store.disciplines.create(data)).id);
  }
  for (const { disciplineKey, data } of plan.assessments) {
    const disciplineId = disciplineIds.get(disciplineKey);
    if (!disciplineId) throw new Error(`Disciplina de exemplo inexistente: ${disciplineKey}`);
    await store.assessments.create({ ...data, disciplineId });
  }
  for (const project of plan.projects) await store.projects.create(project);
}
