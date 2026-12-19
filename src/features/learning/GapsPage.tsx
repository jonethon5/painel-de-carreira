import { Check, GraduationCap, HelpCircle, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { Menu, type MenuItem } from '../../components/Menu';
import { Topbar } from '../../components/Topbar';
import { gapFieldsSchema } from '../../domain/schemas';
import type { Gap } from '../../domain/types';
import { useLearningActions } from './useLearningActions';

type Show = 'open' | 'resolved';

/** Lacunas: o que você usa mas não sabe explicar. A fila de estudo para entrevista. */
export function GapsPage() {
  const { store, gaps, tracks, topics } = useData();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const actions = useLearningActions();
  const [show, setShow] = useState<Show>('open');
  const [title, setTitle] = useState('');
  const [context, setContext] = useState('');

  const sortedTracks = useMemo(() => [...tracks].sort((a, b) => a.order - b.order), [tracks]);
  const visible = gaps
    .filter((g) => (show === 'open' ? !g.resolvedAt : g.resolvedAt))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const openCount = gaps.filter((g) => !g.resolvedAt).length;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const result = gapFieldsSchema.safeParse({ title, context: context.trim() || undefined });
    if (!result.success) return;
    await store.gaps.create(result.data);
    setTitle('');
    setContext('');
    setShow('open');
    toast('Lacuna anotada');
  };

  const studyItems = (gap: Gap): MenuItem[] =>
    sortedTracks.length === 0
      ? [
          {
            label: 'Crie uma trilha primeiro',
            section: 'Estudar como tópico',
            disabled: true,
            onSelect: () => undefined,
          },
        ]
      : sortedTracks.map((track, index) => ({
          label: `Em ${track.name}`,
          section: index === 0 ? 'Estudar como tópico' : undefined,
          onSelect: async () => {
            const topic = await actions.createTopic(track, gap.title);
            await store.gaps.update(gap.id, { topicId: topic.id, trackId: track.id });
            navigate(`/aprendizado/topico/${topic.id}`);
          },
        }));

  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          { label: 'Lacunas' },
        ]}
      />
      <div className="content content-narrow">
        <p className="page-intro">
          Coisas que você usa, mas não saberia explicar numa entrevista (event loop, transações,
          idempotência…). Anote aqui e transforme em tópico quando for estudar.
        </p>

        <form className="inline-form inline-form-row gap-form" onSubmit={add}>
          <input
            className="input"
            aria-label="Nova lacuna"
            placeholder="O que você não sabe explicar?"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="input"
            aria-label="Onde apareceu (opcional)"
            placeholder="Onde apareceu (opcional)"
            value={context}
            maxLength={1000}
            onChange={(e) => setContext(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            <Plus size={14} aria-hidden />
            Anotar
          </button>
        </form>

        <div className="toggle gap-toggle" role="group" aria-label="Mostrar">
          <button type="button" aria-pressed={show === 'open'} onClick={() => setShow('open')}>
            Abertas ({openCount})
          </button>
          <button
            type="button"
            aria-pressed={show === 'resolved'}
            onClick={() => setShow('resolved')}
          >
            Resolvidas ({gaps.length - openCount})
          </button>
        </div>

        {visible.length === 0 ? (
          <p className="list-empty">
            <HelpCircle size={16} aria-hidden />{' '}
            {show === 'open' ? 'Nenhuma lacuna aberta.' : 'Nenhuma lacuna resolvida ainda.'}
          </p>
        ) : (
          <ul className="gap-list">
            {visible.map((gap) => {
              const topic = gap.topicId ? topics.find((t) => t.id === gap.topicId) : undefined;
              return (
                <li key={gap.id}>
                  <div className="gap-text">
                    <strong>{gap.title}</strong>
                    {gap.context && <span className="muted">{gap.context}</span>}
                    {topic && (
                      <Link to={`/aprendizado/topico/${topic.id}`} className="gap-topic">
                        Em estudo: {topic.title}
                      </Link>
                    )}
                  </div>
                  <Menu
                    label={`Ações de ${gap.title}`}
                    items={[
                      ...(topic ? [] : studyItems(gap)),
                      gap.resolvedAt
                        ? {
                            label: 'Reabrir',
                            icon: <RotateCcw size={14} aria-hidden />,
                            separatorBefore: !topic,
                            onSelect: () =>
                              void store.gaps.update(gap.id, { resolvedAt: undefined }),
                          }
                        : {
                            label: 'Marcar como resolvida',
                            icon: <Check size={14} aria-hidden />,
                            separatorBefore: !topic,
                            onSelect: async () => {
                              await store.gaps.update(gap.id, {
                                resolvedAt: new Date().toISOString(),
                              });
                              toast('Lacuna resolvida');
                            },
                          },
                      {
                        label: 'Excluir',
                        icon: <Trash2 size={14} aria-hidden />,
                        destructive: true,
                        separatorBefore: true,
                        onSelect: async () => {
                          const ok = await confirm({
                            title: 'Excluir lacuna?',
                            message: gap.title,
                            confirmLabel: 'Excluir',
                            destructive: true,
                          });
                          if (ok) await store.gaps.remove(gap.id);
                        },
                      },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
