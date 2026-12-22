import { BookA, Check, GraduationCap, Repeat, Trash2, Undo2, Zap } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { DatePick } from '../../components/DatePick';
import { Topbar } from '../../components/Topbar';
import { normalizeSearch as fold } from '../../domain/applications';
import { studyLimitsOf } from '../../domain/dailyReview';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import { REVIEW_GRADE_LABELS } from '../../domain/enums';
import { exerciseCode } from '../../domain/exercises';
import { fileNameFor, languageFor } from '../../domain/highlight';
import { reviewStepLabel } from '../../domain/learning';
import { REVIEW_STEPS } from '../../domain/schemas';
import {
  areaOptions,
  byName,
  findTermByName,
  hasMeaning,
  relatedTerms,
  termLabel,
  termsForTrack,
  termState,
} from '../../domain/terms';
import type { EntityPatch, Term } from '../../domain/types';
import { AutoField } from './AutoField';
import { CodeEditor } from './CodeEditor';
import { LinkPanel } from './LinkPanel';
import { SourcesEditor } from './SourcesEditor';
import { exercisePath, termPath, termsPath, topicPath, trackTermsPath } from './presentation';
import { useTermActions } from './useTermActions';

export function TermPage() {
  const { termId } = useParams();
  const { terms, ready } = useData();
  if (!ready) return null;
  const term = terms.find((t) => t.id === termId);
  if (!term) return <Navigate to={termsPath} replace />;
  // A chave mantém os rascunhos dos campos enquanto o termo é salvo.
  return <TermSheet key={term.id} term={term} />;
}

function TermSheet({ term }: { term: Term }) {
  const { terms, topics, tracks, exercises } = useData();
  const navigate = useNavigate();
  const actions = useTermActions();
  const save = (patch: EntityPatch<Term>) => void actions.updateTerm(term, patch);
  const trackName = new Map(tracks.map((t) => [t.id, t.name]));
  const related = relatedTerms(term, terms);
  const linkedTopics = topics.filter((t) => term.topicIds.includes(t.id));
  const linkedExercises = exercises.filter((e) => term.exerciseIds.includes(e.id));
  const exerciseLabel = (e: (typeof exercises)[number]) =>
    `${trackName.get(e.trackId) ?? ''} ${exerciseCode(e)} · ${e.title}`.trim();
  const track = tracks.find((t) => t.id === term.trackId);
  // Termo de uma trilha se liga aos da mesma trilha e aos gerais; um geral, a qualquer um.
  const relatable = (term.trackId ? termsForTrack(terms, term.trackId) : terms).filter(
    (t) => t.id !== term.id && !t.deletedAt,
  );
  const withTrack = (t: Term) => {
    const name = t.trackId ? trackName.get(t.trackId) : undefined;
    return name && t.trackId !== term.trackId ? `${t.name} (${name})` : t.name;
  };
  const back = track ? trackTermsPath(track.id) : termsPath;

  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          track ? { label: `Termos de ${track.name}`, to: back } : { label: 'Termos', to: back },
          { label: term.name },
        ]}
        actions={<span className="muted hide-mobile">Salvo automaticamente</span>}
      />

      <div className="content lesson term-sheet">
        <div className="lesson-main">
          <header className="lesson-head">
            <span className="lesson-kicker">
              <BookA size={13} aria-hidden /> Termo{track && ` · ${track.name}`}
              {term.area && ` · ${term.area}`}
            </span>
            <NameInput term={term} onSave={(name) => save({ name })} />
            <label className="term-acronym-field">
              <span>Sigla</span>
              <AcronymInput value={term.acronym} onSave={(acronym) => save({ acronym })} />
            </label>
          </header>

          <section className="lesson-section">
            <AutoField
              label="O que é"
              value={term.meaning}
              onSave={(meaning) => save({ meaning })}
              rows={4}
              placeholder="Com as suas palavras, como explicaria numa entrevista."
              hint="É a resposta escondida na revisão."
            />
            <AutoField
              label="Para que serve"
              value={term.purpose}
              onSave={(purpose) => save({ purpose })}
              rows={3}
              placeholder="O problema que resolve."
            />
            <div className="field">
              <span className="field-label">Exemplo</span>
              <CodeEditor
                label="Exemplo"
                value={term.example}
                onSave={(example) => save({ example })}
                fileName={fileNameFor(track?.name, 'exemplo')}
                language={languageFor(track?.name)}
                placeholder="// Código, comando ou situação."
                minHeight={160}
                showHint={false}
              />
            </div>
            <AutoField
              label="Onde usei ou vi"
              value={term.seenAt}
              onSave={(seenAt) => save({ seenAt })}
              single
              maxLength={300}
              placeholder="Ex.: sistema do trabalho, baixa de estoque"
            />
          </section>

          <section className="lesson-section">
            <h2>Fontes</h2>
            <p className="section-hint">Onde você aprendeu: conversas com IA, vídeos, artigos.</p>
            <SourcesEditor links={term.links} onChange={(links) => save({ links })} />
          </section>

          <LinkPanel
            title="Termos relacionados"
            emptyText="Nenhum termo ligado. O link vale nos dois sentidos."
            linked={related.map((t) => ({ id: t.id, label: termLabel(t), to: termPath(t.id) }))}
            options={relatable.sort(byName).map((t) => ({ id: t.id, label: withTrack(t) }))}
            onLink={(id) => actions.linkRelated(term, id)}
            onUnlink={(id) => actions.unlinkRelated(term, id)}
            onCreate={(name) => actions.createRelated(term, name)}
            placeholder="Procurar termo ou criar um novo"
            createLabel="Criar termo"
            unlinkLabel={(label) => `Desligar ${label}`}
          />
          <LinkPanel
            title="Tópicos"
            emptyText="Nenhum tópico ligado."
            linked={linkedTopics.map((t) => ({ id: t.id, label: t.title, to: topicPath(t.id) }))}
            options={[...topics]
              // Os tópicos da trilha do termo vêm primeiro.
              .sort(
                (a, b) =>
                  Number(b.trackId === term.trackId) - Number(a.trackId === term.trackId) ||
                  a.title.localeCompare(b.title, 'pt-BR'),
              )
              .map((t) => ({
                id: t.id,
                label:
                  t.trackId === term.trackId
                    ? t.title
                    : `${t.title} (${trackName.get(t.trackId) ?? ''})`,
              }))}
            onLink={(id) => actions.setLink(term.id, 'topicIds', id, true)}
            onUnlink={(id) => actions.setLink(term.id, 'topicIds', id, false)}
            placeholder="Procurar tópico"
            unlinkLabel={(label) => `Desligar o tópico ${label}`}
          />
          <LinkPanel
            title="Exercícios"
            emptyText="Nenhum exercício ligado."
            linked={linkedExercises.map((e) => ({
              id: e.id,
              label: exerciseLabel(e),
              to: exercisePath(e.id),
            }))}
            options={[...exercises]
              .sort(
                (a, b) =>
                  (trackName.get(a.trackId) ?? '').localeCompare(trackName.get(b.trackId) ?? '') ||
                  a.number - b.number,
              )
              .map((e) => ({ id: e.id, label: exerciseLabel(e) }))}
            onLink={(id) => actions.setLink(term.id, 'exerciseIds', id, true)}
            onUnlink={(id) => actions.setLink(term.id, 'exerciseIds', id, false)}
            placeholder="Procurar exercício"
            unlinkLabel={(label) => `Desligar o exercício ${label}`}
          />
        </div>

        <aside className="lesson-side">
          <TrackCard term={term} />
          <AreaCard term={term} onSave={(area) => save({ area })} />
          <ReviewCard term={term} />
          <div className="side-card">
            <h3>Confirmado em</h3>
            <DatePick
              label="Confirmado em"
              value={term.checkedAt}
              today={toLocalDate(new Date())}
              emptyLabel="Marcar data"
              clearLabel="Tirar a data"
              onChange={(checkedAt) => save({ checkedAt })}
            />
            <p className="side-hint">Para termos que mudam com a versão da ferramenta.</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-danger-text"
            onClick={async () => {
              if (await actions.removeTerm(term)) navigate(back);
            }}
          >
            <Trash2 size={14} aria-hidden />
            Excluir termo
          </button>
        </aside>
      </div>
    </>
  );
}

/** Nome no cabeçalho. Não deixa repetir o nome de outro termo. */
function NameInput({ term, onSave }: { term: Term; onSave: (name: string) => void }) {
  const { terms } = useData();
  const toast = useToast();
  const [draft, setDraft] = useState(term.name);
  const commit = () => {
    const name = draft.trim();
    const other = findTermByName(
      terms.filter((t) => t.id !== term.id),
      name,
      term.trackId,
    );
    if (!name || other) {
      if (other) {
        toast(`Já existe “${other.name}” ${term.trackId ? 'nesta trilha' : 'entre os gerais'}`);
      }
      setDraft(term.name);
    } else if (name !== term.name) onSave(name);
  };
  return (
    <h1 className="lesson-title">
      <label className="sr-only" htmlFor="term-name">
        Termo
      </label>
      <input
        id="term-name"
        value={draft}
        maxLength={120}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </h1>
  );
}

function AcronymInput({
  value,
  onSave,
}: {
  value: string | undefined;
  onSave: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const commit = () => {
    const next = draft.trim() || undefined;
    if (next !== value) onSave(next);
  };
  return (
    <input
      className="input"
      value={draft}
      maxLength={40}
      placeholder="Opcional"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

/** Trilha: o termo pode ser de uma linguagem (ex.: "Interface" em Java) ou geral. */
function TrackCard({ term }: { term: Term }) {
  const { tracks } = useData();
  const actions = useTermActions();
  return (
    <div className="side-card">
      <h3>Trilha</h3>
      <select
        className="input"
        aria-label="Trilha"
        value={term.trackId ?? ''}
        onChange={(e) => void actions.moveToTrack(term, e.target.value || undefined)}
      >
        <option value="">Nenhuma (termo geral)</option>
        {tracks.map((track) => (
          <option key={track.id} value={track.id}>
            {track.name}
          </option>
        ))}
      </select>
      <p className="side-hint">
        Com trilha, aparece na aba Termos dela. Geral serve para qualquer linguagem.
      </p>
    </div>
  );
}

const NEW_AREA = '__nova__';

/** Área: escolher da lista ou criar uma nova na hora. */
function AreaCard({ term, onSave }: { term: Term; onSave: (area: string | undefined) => void }) {
  const { terms } = useData();
  const actions = useTermActions();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const options = areaOptions(actions.areas, terms);

  const create = async () => {
    const area = name.trim();
    if (!area) return setCreating(false);
    const known = options.find((a) => fold(a) === fold(area));
    if (!known) await actions.saveAreas([...actions.areas, area]);
    onSave(known ?? area);
    setName('');
    setCreating(false);
  };

  return (
    <div className="side-card">
      <h3>Área</h3>
      {creating ? (
        <form
          className="term-area-new"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input
            className="input"
            aria-label="Nome da nova área"
            placeholder="Nome da nova área"
            value={name}
            maxLength={40}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="btn btn-sm">
            Criar
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setCreating(false)}>
            Cancelar
          </button>
        </form>
      ) : (
        <select
          className="input"
          aria-label="Área"
          value={term.area ?? ''}
          onChange={(e) => {
            if (e.target.value === NEW_AREA) setCreating(true);
            else onSave(e.target.value || undefined);
          }}
        >
          <option value="">Sem área</option>
          {options.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
          <option value={NEW_AREA}>+ Nova área…</option>
        </select>
      )}
    </div>
  );
}

function ReviewCard({ term }: { term: Term }) {
  const { settings } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const actions = useTermActions();
  const state = termState(term);
  const perDay = studyLimitsOf(settings).newTermsPerDay;

  return (
    <div className="side-card">
      <h3>Revisões</h3>
      {state === 'known' && <p className="side-hint">Já sei: fica fora da fila de revisões.</p>}
      {state === 'pending' && (
        <>
          <p className="side-hint">
            {term.releasedAt
              ? 'Revisões pausadas. Libere de novo ou marque uma data.'
              : perDay > 0
                ? `Pendente: entra na revisão pela liberação automática (${perDay} por dia, na ordem de cadastro).`
                : 'Pendente: a liberação automática está desligada em Ajustes.'}
          </p>
          {!term.releasedAt && perDay > 0 && !hasMeaning(term) && (
            <p className="side-hint">Escreva “O que é” para ele entrar na liberação automática.</p>
          )}
          <button type="button" className="btn" onClick={() => void actions.release(term)}>
            <Zap size={14} aria-hidden />
            Liberar agora
          </button>
        </>
      )}
      {state !== 'pending' && (
        <div className="side-row">
          <span>Próxima</span>
          <DatePick
            label="Próxima revisão"
            value={term.reviewDue}
            today={today}
            emptyLabel="Agendar"
            clearLabel="Pausar revisões"
            highlightDue
            onChange={(date) => void actions.setReviewDate(term, date)}
          />
        </div>
      )}
      {state === 'review' && (
        <>
          <span className="step-dots" aria-label={reviewStepLabel(term.reviewStep)}>
            {REVIEW_STEPS.map((days, index) => (
              <span key={days} data-done={index < term.reviewStep || undefined}>
                {days}d
              </span>
            ))}
          </span>
          <p className="side-hint">{reviewStepLabel(term.reviewStep)}</p>
          <button
            type="button"
            className="btn"
            onClick={() => navigate(`/aprendizado/revisao?termo=${term.id}`)}
          >
            <Repeat size={14} aria-hidden />
            Revisar agora
          </button>
        </>
      )}
      {(term.reviewLog?.length ?? 0) > 0 && (
        <ul className="review-history" aria-label="Últimas revisões">
          {(term.reviewLog ?? [])
            .slice(-5)
            .reverse()
            .map((entry) => (
              <li key={entry.at}>
                {formatDayMonth(toLocalDate(new Date(entry.at)))}:{' '}
                {REVIEW_GRADE_LABELS[entry.grade]}
              </li>
            ))}
        </ul>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-start"
        aria-pressed={state === 'known'}
        onClick={() => void actions.setKnown(term, state !== 'known')}
      >
        {state === 'known' ? <Undo2 size={14} aria-hidden /> : <Check size={14} aria-hidden />}
        {state === 'known' ? 'Voltar para as revisões' : 'Já sei'}
      </button>
    </div>
  );
}
