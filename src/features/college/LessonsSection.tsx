import { ArrowDown, ArrowUp, Pencil, PlayCircle, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useConfirm } from '../../app/contexts';
import { Menu } from '../../components/Menu';
import { LESSON_ITEM_LABELS, type LessonItemKind } from '../../domain/enums';
import {
  continuePoint,
  lessonProgress,
  lessonsEngagement,
  missingItemKinds,
  moveLesson,
  newLesson,
} from '../../domain/lessons';
import type { Discipline, Lesson, LessonItem } from '../../domain/types';
import { useCollegeActions } from './useCollegeActions';

const newId = () => crypto.randomUUID();

/** Aulas da disciplina com o progresso de cada item, como no AVA. */
export function LessonsSection({ discipline }: { discipline: Discipline }) {
  const actions = useCollegeActions();
  const confirm = useConfirm();
  const lessons = discipline.lessons ?? [];
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    const point = continuePoint(discipline.lessons);
    return new Set(point ? [point.lesson.id] : []);
  });
  const [title, setTitle] = useState('');

  const engagement = lessonsEngagement(lessons);
  const point = continuePoint(lessons);
  const save = (next: Lesson[]) => void actions.saveLessons(discipline, next);
  const update = (lesson: Lesson) => save(lessons.map((l) => (l.id === lesson.id ? lesson : l)));
  const toggle = (id: string, open: boolean) =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    save([...lessons, newLesson(title, newId)]);
    setTitle('');
  };

  const remove = async (lesson: Lesson) => {
    const ok = await confirm({
      title: 'Excluir aula?',
      message: `${lesson.title} e o progresso dela.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (ok) save(lessons.filter((l) => l.id !== lesson.id));
  };

  const goToContinue = () => {
    if (!point) return;
    toggle(point.lesson.id, true);
    // Espera o <details> abrir antes de rolar.
    requestAnimationFrame(() =>
      document
        .getElementById(`aula-${point.lesson.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    );
  };

  return (
    <section className="college-section">
      <div className="college-section-head">
        <h2 className="section-title">Aulas</h2>
        {engagement !== null && (
          <div className="aulas-engagement" title="Média do progresso das aulas">
            <span className="aulas-bar" aria-hidden>
              <span style={{ width: `${engagement}%` }} />
            </span>
            <span>
              <strong>{engagement}%</strong> de engajamento
            </span>
          </div>
        )}
      </div>

      {point && (
        <button type="button" className="aulas-continue" onClick={goToContinue}>
          <PlayCircle size={16} aria-hidden />
          <span>
            Continuar de onde parei: <strong>Aula {point.number}</strong> · {point.lesson.title}
            {point.item && (
              <span className="muted">
                {' '}
                · {LESSON_ITEM_LABELS[point.item.kind]} ({point.item.progress}%)
              </span>
            )}
          </span>
        </button>
      )}

      {lessons.length === 0 ? (
        <p className="college-empty">
          Adicione as aulas pelo nome, na ordem do AVA. Cada uma vem com rota de aprendizagem,
          videoaula, leitura e aula prática para marcar o quanto já fez.
        </p>
      ) : (
        <ol className="aula-list">
          {lessons.map((lesson, index) => (
            <LessonRow
              key={lesson.id}
              lesson={lesson}
              number={index + 1}
              count={lessons.length}
              open={openIds.has(lesson.id)}
              onToggle={(open) => toggle(lesson.id, open)}
              onChange={update}
              onMove={(direction) => save(moveLesson(lessons, lesson.id, direction))}
              onRemove={() => void remove(lesson)}
            />
          ))}
        </ol>
      )}

      <form className="topic-add aula-add" onSubmit={add}>
        <Plus size={15} aria-hidden />
        <label className="sr-only" htmlFor="new-lesson">
          Nova aula
        </label>
        <input
          id="new-lesson"
          className="input"
          placeholder={`Aula ${lessons.length + 1}: nome da aula. Ex.: Spring Framework`}
          value={title}
          maxLength={160}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!title.trim()}>
          Adicionar aula
        </button>
      </form>
    </section>
  );
}

interface LessonRowProps {
  lesson: Lesson;
  number: number;
  count: number;
  open: boolean;
  onToggle: (open: boolean) => void;
  onChange: (lesson: Lesson) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

function LessonRow({
  lesson,
  number,
  count,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: LessonRowProps) {
  const [renaming, setRenaming] = useState(false);
  const progress = lessonProgress(lesson);
  const missing = missingItemKinds(lesson);

  const setItem = (item: LessonItem) =>
    onChange({ ...lesson, items: lesson.items.map((i) => (i.id === item.id ? item : i)) });

  const rename = (value: string) => {
    setRenaming(false);
    const title = value.trim();
    if (title && title !== lesson.title) onChange({ ...lesson, title });
  };

  return (
    <li id={`aula-${lesson.id}`} className="aula-row" data-done={progress === 100 || undefined}>
      <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
        <summary>
          <span className="aula-num">Aula {number}</span>
          {renaming ? (
            <input
              className="input aula-rename"
              aria-label="Nome da aula"
              defaultValue={lesson.title}
              maxLength={160}
              autoFocus
              onClick={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
                if (e.key === 'Escape') setRenaming(false);
                if (e.key === ' ') e.stopPropagation();
              }}
              onBlur={(e) => rename(e.target.value)}
            />
          ) : (
            <span className="aula-title">{lesson.title}</span>
          )}
          <span className="aulas-bar aula-bar" aria-hidden>
            <span style={{ width: `${progress}%` }} />
          </span>
          <span className="aula-pct">{progress}%</span>
        </summary>

        <div className="aula-body">
          {lesson.items.length === 0 && <p className="side-hint">Sem itens nesta aula.</p>}
          <ul className="aula-items">
            {lesson.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onChange={setItem}
                onRemove={() =>
                  onChange({ ...lesson, items: lesson.items.filter((i) => i.id !== item.id) })
                }
              />
            ))}
          </ul>
          <div className="aula-foot">
            {missing.length > 0 && lesson.items.length < 10 && (
              <select
                className="input aula-add-item"
                aria-label="Adicionar item à aula"
                value=""
                onChange={(e) => {
                  const kind = e.target.value as LessonItemKind;
                  if (kind) {
                    onChange({
                      ...lesson,
                      items: [...lesson.items, { id: newId(), kind, progress: 0 }],
                    });
                  }
                }}
              >
                <option value="">+ Adicionar item…</option>
                {missing.map((kind) => (
                  <option key={kind} value={kind}>
                    {LESSON_ITEM_LABELS[kind]}
                  </option>
                ))}
              </select>
            )}
            <Menu
              label={`Ações da aula ${number}`}
              items={[
                {
                  label: 'Renomear',
                  icon: <Pencil size={14} aria-hidden />,
                  onSelect: () => setRenaming(true),
                },
                {
                  label: 'Subir',
                  icon: <ArrowUp size={14} aria-hidden />,
                  disabled: number === 1,
                  onSelect: () => onMove(-1),
                },
                {
                  label: 'Descer',
                  icon: <ArrowDown size={14} aria-hidden />,
                  disabled: number === count,
                  onSelect: () => onMove(1),
                },
                {
                  label: 'Excluir aula',
                  icon: <Trash2 size={14} aria-hidden />,
                  destructive: true,
                  separatorBefore: true,
                  onSelect: onRemove,
                },
              ]}
            />
          </div>
        </div>
      </details>
    </li>
  );
}

function ItemRow({
  item,
  onChange,
  onRemove,
}: {
  item: LessonItem;
  onChange: (item: LessonItem) => void;
  onRemove: () => void;
}) {
  const label = LESSON_ITEM_LABELS[item.kind];
  const [draft, setDraft] = useState(String(item.progress));
  const [synced, setSynced] = useState(item.progress);
  // Quando o valor muda fora daqui (marcou feito), o campo acompanha.
  if (synced !== item.progress) {
    setSynced(item.progress);
    setDraft(String(item.progress));
  }

  const commit = () => {
    const value = Math.round(Number(draft.replace(',', '.')));
    if (!Number.isFinite(value) || draft.trim() === '') {
      setDraft(String(item.progress));
      return;
    }
    const progress = Math.min(100, Math.max(0, value));
    setDraft(String(progress));
    if (progress !== item.progress) onChange({ ...item, progress });
  };

  return (
    <li className="aula-item" data-done={item.progress === 100 || undefined}>
      <label className="check">
        <input
          type="checkbox"
          checked={item.progress === 100}
          onChange={(e) => onChange({ ...item, progress: e.target.checked ? 100 : 0 })}
        />
        {label}
      </label>
      <span className="aulas-bar aula-item-bar" aria-hidden>
        <span style={{ width: `${item.progress}%` }} />
      </span>
      <span className="aula-item-pct">
        <input
          className="input"
          inputMode="numeric"
          aria-label={`Progresso de ${label}, em %`}
          value={draft}
          maxLength={3}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        %
      </span>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={`Tirar ${label} desta aula`}
        onClick={onRemove}
      >
        <X size={14} aria-hidden />
      </button>
    </li>
  );
}
