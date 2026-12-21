import { useEffect } from 'react';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { studyLimitsOf } from '../../domain/dailyReview';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import type { ReviewGrade } from '../../domain/enums';
import { reviewPatch } from '../../domain/review';
import {
  findTermByName,
  newTerm,
  releasePatch,
  sameTermName,
  termAreaList,
  termsToRelease,
  type TermDraft,
} from '../../domain/terms';
import type { EntityPatch, NewEntity, Term } from '../../domain/types';
import type { DataStore } from '../../storage';

/** Liberações automáticas em fila, para duas abas ou dois efeitos não liberarem em dobro. */
let releaseQueue: Promise<unknown> = Promise.resolve();

/** Solta os termos novos do dia (até o limite), na ordem de cadastro. */
export function releaseNewTerms(store: DataStore, limit: number, now = new Date()) {
  const run = releaseQueue.then(async () => {
    const today = toLocalDate(now);
    const ready = termsToRelease(await store.terms.list(), today, limit);
    for (const term of ready) await store.terms.update(term.id, releasePatch(now, false));
    return ready.length;
  });
  releaseQueue = run.catch(() => undefined);
  return run;
}

/**
 * Liberação automática: ao abrir o app e na virada do dia, os termos pendentes entram na
 * revisão, até o limite de novos por dia.
 */
export function useTermAutoRelease() {
  const { store, terms, settings, ready } = useData();
  const { today } = useToday();
  const limit = studyLimitsOf(settings).newTermsPerDay;
  const waiting = ready && termsToRelease(terms, today, limit).length > 0;
  useEffect(() => {
    if (waiting) void releaseNewTerms(store, limit);
  }, [store, limit, today, waiting]);
}

type LinkField = 'topicIds' | 'exerciseIds';

/** Ações dos termos do glossário. */
export function useTermActions() {
  const { store, terms, settings } = useData();
  const toast = useToast();
  const confirm = useConfirm();

  const fresh = async (id: string) => store.terms.get(id);

  /** Cria só com o nome. Se já existe um com o mesmo nome na mesma trilha, devolve ele. */
  const createTerm = async (name: string, extra: Partial<NewEntity<Term>> = {}) => {
    const existing = findTermByName(await store.terms.list(), name, extra.trackId);
    if (existing) return { term: existing, created: false };
    const term = await store.terms.create({ ...newTerm(name), ...extra });
    return { term, created: true };
  };

  const updateTerm = (term: Term, patch: EntityPatch<Term>) => store.terms.update(term.id, patch);

  const removeTerm = async (term: Term) => {
    const ok = await confirm({
      title: 'Excluir termo?',
      message: `${term.name}. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return false;
    for (const other of await store.terms.list()) {
      if (other.relatedTermIds.includes(term.id)) {
        await store.terms.update(other.id, {
          relatedTermIds: other.relatedTermIds.filter((id) => id !== term.id),
        });
      }
    }
    await store.terms.remove(term.id);
    toast('Termo excluído');
    return true;
  };

  /** Liga dois termos (vale nos dois sentidos). */
  const linkRelated = async (term: Term, otherId: string) => {
    const current = await fresh(term.id);
    const other = await fresh(otherId);
    if (!current || !other || current.id === other.id) return;
    if (current.relatedTermIds.includes(other.id) || other.relatedTermIds.includes(current.id)) {
      return;
    }
    await store.terms.update(current.id, {
      relatedTermIds: [...current.relatedTermIds, other.id],
    });
  };

  /** Desliga dois termos, dos dois lados. */
  const unlinkRelated = async (term: Term, otherId: string) => {
    for (const [id, remove] of [
      [term.id, otherId],
      [otherId, term.id],
    ] as const) {
      const item = await fresh(id);
      if (item?.relatedTermIds.includes(remove)) {
        await store.terms.update(id, {
          relatedTermIds: item.relatedTermIds.filter((x) => x !== remove),
        });
      }
    }
  };

  /** Cria um termo na mesma trilha (ou acha o de mesmo nome) e liga ao termo atual. */
  const createRelated = async (term: Term, name: string) => {
    const { term: other, created } = await createTerm(name, { trackId: term.trackId });
    await linkRelated(term, other.id);
    toast(created ? `Termo “${other.name}” criado e ligado` : `Ligado a “${other.name}”`);
  };

  /** Liga ou desliga o termo de um tópico ou exercício. */
  const setLink = async (termId: string, field: LinkField, id: string, on: boolean) => {
    const term = await fresh(termId);
    if (!term) return;
    const has = term[field].includes(id);
    if (on === has) return;
    await store.terms.update(termId, {
      [field]: on ? [...term[field], id] : term[field].filter((x) => x !== id),
    });
  };

  /**
   * No tópico ou no exercício: liga um termo pelo nome. Procura primeiro na trilha, depois
   * entre os gerais; se não existir, cria na trilha.
   */
  const linkByName = async (field: LinkField, id: string, name: string, trackId?: string) => {
    const list = await store.terms.list();
    const existing = findTermByName(list, name, trackId) ?? findTermByName(list, name);
    const { term, created } = existing
      ? { term: existing, created: false }
      : await createTerm(name, { [field]: [id], trackId });
    if (!created) await setLink(term.id, field, id, true);
    toast(created ? `Termo “${term.name}” criado (pendente)` : `Ligado a “${term.name}”`);
  };

  /** "Liberar agora": entra na revisão de hoje sem esperar a liberação automática. */
  const release = async (term: Term) => {
    await store.terms.update(term.id, releasePatch(new Date(), true));
    toast('Liberado: entra na revisão de hoje');
  };

  /** Muda a trilha do termo (ou deixa geral). Não deixa repetir nome na trilha nova. */
  const moveToTrack = async (term: Term, trackId: string | undefined) => {
    const clash = findTermByName(
      (await store.terms.list()).filter((t) => t.id !== term.id),
      term.name,
      trackId,
    );
    if (clash) {
      toast(`Já existe “${clash.name}” ${trackId ? 'nessa trilha' : 'entre os termos gerais'}`);
      return false;
    }
    await store.terms.update(term.id, { trackId });
    return true;
  };

  const setKnown = async (term: Term, known: boolean) => {
    await store.terms.update(term.id, { knownAt: known ? new Date().toISOString() : undefined });
    toast(known ? 'Marcado como “Já sei”: fica fora das revisões' : 'Voltou para as revisões');
  };

  /** Muda à mão a data da próxima revisão; sem data, as revisões ficam pausadas. */
  const setReviewDate = async (term: Term, date: string | undefined) => {
    const now = new Date();
    await store.terms.update(term.id, {
      reviewDue: date,
      reviewStep: date ? term.reviewStep : 0,
      ...(date && !term.releasedAt
        ? { releasedAt: now.toISOString(), releasedManually: true }
        : {}),
    });
    toast(date ? `Revisão marcada para ${formatDayMonth(date)}` : 'Revisões pausadas');
  };

  /** Dá a nota da revisão do termo. Errar um "Já sei" volta ele para a fila. */
  const review = async (term: Term, grade: ReviewGrade) => {
    const now = new Date();
    const current = (await fresh(term.id)) ?? term;
    return store.terms.update(term.id, {
      ...reviewPatch(current, grade, toLocalDate(now), now),
      ...(grade === 'again' && current.knownAt ? { knownAt: undefined } : {}),
    });
  };

  /**
   * Importação em lote: todos entram como pendentes, na trilha escolhida (ou gerais).
   * Ignora nomes que já existem na mesma trilha.
   */
  const importDrafts = async (drafts: readonly TermDraft[], trackId?: string) => {
    const existing = await store.terms.list();
    let created = 0;
    const done: string[] = [];
    for (const draft of drafts) {
      if (
        findTermByName(existing, draft.name, trackId) ||
        done.some((n) => sameTermName(n, draft.name))
      ) {
        continue;
      }
      await store.terms.create(newTerm(draft.name, { ...draft, trackId }));
      done.push(draft.name);
      created += 1;
    }
    toast(
      created === 0
        ? 'Nenhum termo novo'
        : `${created === 1 ? '1 termo criado' : `${created} termos criados`} como pendentes`,
    );
    return created;
  };

  const areas = termAreaList(settings);

  /** Grava a lista de áreas (ordem e nomes). */
  const saveAreas = (list: string[]) => store.settings.update({ termAreas: list });

  /** Renomeia uma área na lista e nos termos que usam ela. */
  const renameArea = async (from: string, to: string) => {
    const name = to.trim();
    if (!name || name === from) return;
    await saveAreas(areas.map((a) => (a === from ? name : a)));
    for (const term of await store.terms.list()) {
      if (term.area && sameTermName(term.area, from)) {
        await store.terms.update(term.id, { area: name });
      }
    }
  };

  const termsOf = (field: LinkField, id: string) => terms.filter((t) => t[field].includes(id));

  return {
    createTerm,
    updateTerm,
    removeTerm,
    linkRelated,
    unlinkRelated,
    createRelated,
    setLink,
    linkByName,
    moveToTrack,
    release,
    setKnown,
    setReviewDate,
    review,
    importDrafts,
    areas,
    saveAreas,
    renameArea,
    termsOf,
  };
}
