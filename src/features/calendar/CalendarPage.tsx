import {
  Briefcase,
  CalendarDays,
  Check,
  CalendarPlus,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  School,
  Plus,
} from 'lucide-react';
import { type CSSProperties, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { Topbar } from '../../components/Topbar';
import {
  calendarItems,
  calendarTitle,
  type CalendarColor,
  type CalendarItem,
  type CalendarView,
  itemsByDate,
  shiftAnchor,
} from '../../domain/calendar';
import { formatWeekdayDate, monthGrid, parseLocalDate, weekDays } from '../../domain/dates';
import { historyByDate, historyItems, historyLabel, type HistoryItem } from '../../domain/history';
import { TASK_CATEGORIES, TASK_CATEGORY_LABELS } from '../../domain/enums';
import type { Task } from '../../domain/types';
import { IcsDialog } from '../alerts/IcsDialog';
import { TaskForm, type TaskFormState } from '../tasks/TaskForm';
import { CATEGORY_COLOR } from '../tasks/presentation';
import { useTaskActions } from '../tasks/useTaskActions';

type Editing = { mode: 'new'; defaults: Partial<TaskFormState> } | { mode: 'edit'; task: Task };

const CALENDAR_COLOR: Record<CalendarColor, string> = {
  ...CATEGORY_COLOR,
  college: 'var(--c-orange)',
};
const COLOR_LABELS: Record<CalendarColor, string> = {
  ...TASK_CATEGORY_LABELS,
  application: 'Candidatura',
  college: 'Faculdade',
};
const LEGEND: CalendarColor[] = [...TASK_CATEGORIES, 'college'];

const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const MONTH_CELL_ITEMS = 3;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function CalendarPage() {
  const { applications, tasks, topics, disciplines, assessments } = useData();
  const { now, today } = useToday();
  const actions = useTaskActions();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [exporting, setExporting] = useState(false);

  const view: CalendarView = params.get('visao') === 'semana' ? 'semana' : 'mes';
  const rawDate = params.get('data');
  // O dia escolhido também ancora o mês ou a semana na tela.
  const selected = rawDate && LOCAL_DATE.test(rawDate) ? rawDate : today;

  const setParam = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) next.set(key, value);
    setParams(next, { replace: true });
  };
  const select = (date: string) => setParam({ data: date });

  const byDate = useMemo(
    () =>
      itemsByDate(
        calendarItems(applications, tasks, {
          showDone,
          now,
          college: { disciplines, assessments },
        }),
      ),
    [applications, tasks, disciplines, assessments, showDone, now],
  );

  const history = useMemo(
    () =>
      historyByDate(
        historyItems({ applications, tasks, topics, college: { disciplines, assessments } }),
      ),
    [applications, tasks, topics, disciplines, assessments],
  );

  const openHistory = (item: HistoryItem) => {
    switch (item.kind) {
      case 'task': {
        const task = tasks.find((t) => t.id === item.id);
        if (task) setEditing({ mode: 'edit', task });
        return;
      }
      case 'sent':
      case 'interview':
      case 'closed':
        void navigate(`/candidaturas?abrir=${item.id}`);
        return;
      case 'review':
      case 'mastered':
        void navigate(`/aprendizado/topico/${item.id}`);
        return;
      case 'submitted':
        void navigate(`/faculdade/${item.disciplineId ?? ''}`);
    }
  };

  const open = (item: CalendarItem) => {
    if (item.kind === 'application') {
      void navigate(`/candidaturas?abrir=${item.id}`);
      return;
    }
    if (item.kind === 'phase') {
      void navigate(`/candidaturas?abrir=${item.applicationId ?? ''}`);
      return;
    }
    if (item.kind === 'assessment') {
      void navigate(`/faculdade/${item.disciplineId ?? ''}`);
      return;
    }
    const task = tasks.find((t) => t.id === item.id);
    if (task) setEditing({ mode: 'edit', task });
  };
  const add = (date: string) => setEditing({ mode: 'new', defaults: { dueDate: date } });

  const editingTask = editing?.mode === 'edit' ? editing.task : undefined;
  const reviewOfTitle = editingTask?.reviewOf
    ? tasks.find((t) => t.id === editingTask.reviewOf)?.title
    : undefined;

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Calendário', icon: <CalendarDays size={14} aria-hidden /> },
          { label: view === 'mes' ? 'Mês' : 'Semana' },
        ]}
        actions={
          <>
            <div className="toggle" role="group" aria-label="Visualização">
              <button
                type="button"
                aria-pressed={view === 'mes'}
                onClick={() => setParam({ visao: 'mes' })}
              >
                <CalendarDays size={14} aria-hidden />
                Mês
              </button>
              <button
                type="button"
                aria-pressed={view === 'semana'}
                onClick={() => setParam({ visao: 'semana' })}
              >
                <CalendarRange size={14} aria-hidden />
                Semana
              </button>
            </div>
            <button type="button" className="btn" onClick={() => setExporting(true)}>
              <CalendarPlus size={14} aria-hidden />
              <span className="hide-mobile">Exportar .ics</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => add(selected)}>
              <Plus size={15} aria-hidden />
              <span className="hide-mobile">Nova tarefa</span>
              <span className="hide-desktop">Nova</span>
            </button>
          </>
        }
      />

      <div className="subbar cal-bar">
        <div className="cal-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label={view === 'mes' ? 'Mês anterior' : 'Semana anterior'}
            onClick={() => select(shiftAnchor(selected, view, -1))}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => select(today)}
            disabled={selected === today}
          >
            Hoje
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={view === 'mes' ? 'Próximo mês' : 'Próxima semana'}
            onClick={() => select(shiftAnchor(selected, view, 1))}
          >
            <ChevronRight size={16} aria-hidden />
          </button>
          <h2 className="cal-title" aria-live="polite">
            {calendarTitle(selected, view)}
          </h2>
        </div>
        <div className="subbar-end">
          <ul className="cal-legend" aria-label="Cores por categoria">
            {LEGEND.map((color) => (
              <li key={color}>
                <span className="dot" style={{ '--dot': CALENDAR_COLOR[color] } as CSSProperties} />
                {COLOR_LABELS[color]}
              </li>
            ))}
          </ul>
          <label className="check-line">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(e) => setShowDone(e.target.checked)}
            />
            Mostrar concluídas
          </label>
        </div>
      </div>

      {view === 'mes' ? (
        <div className="content content-wide cal-month-layout">
          <MonthGrid
            anchor={selected}
            today={today}
            byDate={byDate}
            history={history}
            onOpenHistory={openHistory}
            onSelect={select}
            onOpen={open}
            onAdd={add}
          />
          <DayPanel
            date={selected}
            today={today}
            items={byDate.get(selected) ?? []}
            done={history.get(selected) ?? []}
            onOpen={open}
            onOpenHistory={openHistory}
            onAdd={add}
          />
        </div>
      ) : (
        <div className="content content-wide">
          <WeekGrid
            anchor={selected}
            today={today}
            byDate={byDate}
            history={history}
            onOpenHistory={openHistory}
            onSelect={select}
            onOpen={open}
            onAdd={add}
          />
        </div>
      )}

      <IcsDialog open={exporting} onClose={() => setExporting(false)} />
      <TaskForm
        open={editing !== null}
        task={editingTask}
        reviewOfTitle={reviewOfTitle}
        defaults={editing?.mode === 'new' ? editing.defaults : undefined}
        onClose={() => setEditing(null)}
        onSubmit={async (fields) => {
          await actions.save(editingTask, fields);
          setEditing(null);
        }}
        onDelete={
          editingTask
            ? async () => {
                if (await actions.remove(editingTask)) setEditing(null);
              }
            : undefined
        }
      />
    </>
  );
}

interface GridProps {
  anchor: string;
  today: string;
  byDate: Map<string, CalendarItem[]>;
  history: Map<string, HistoryItem[]>;
  onSelect: (date: string) => void;
  onOpen: (item: CalendarItem) => void;
  onOpenHistory: (item: HistoryItem) => void;
  onAdd: (date: string) => void;
}

function MonthGrid({ anchor, today, byDate, history, onSelect, onOpen, onAdd }: GridProps) {
  const anchorDate = parseLocalDate(anchor);
  const weeks = monthGrid(anchorDate.getFullYear(), anchorDate.getMonth());
  const month = anchor.slice(0, 7);

  return (
    <div className="cal-month">
      <div className="cal-weekdays" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0]} className="cal-week">
          {week.map((date) => {
            const items = byDate.get(date) ?? [];
            const done = history.get(date)?.length ?? 0;
            const hidden = items.length - MONTH_CELL_ITEMS;
            const classes = [
              'cal-day',
              date.slice(0, 7) !== month && 'is-outside',
              date === today && 'is-today',
              date === anchor && 'is-selected',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              // O clique no fundo do dia é atalho de mouse; pelo teclado, o número do dia faz o mesmo.
              <div key={date} className={classes} onClick={() => onSelect(date)}>
                <div className="cal-day-head">
                  <button
                    type="button"
                    className="cal-day-num"
                    aria-label={`${formatWeekdayDate(date)}, ${countLabel(items.length)}${done ? `, ${doneLabel(done)}` : ''}`}
                    aria-pressed={date === anchor}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(date);
                    }}
                  >
                    {Number(date.slice(8))}
                  </button>
                  {done > 0 && (
                    <span className="cal-done-count" title={doneLabel(done)} aria-hidden>
                      <Check size={11} aria-hidden />
                      <span className="cal-done-n">{done}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    className="cal-add"
                    aria-label={`Nova tarefa em ${formatWeekdayDate(date)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd(date);
                    }}
                  >
                    <Plus size={13} aria-hidden />
                  </button>
                </div>
                <ul className="cal-items">
                  {items.slice(0, MONTH_CELL_ITEMS).map((item) => (
                    <li key={`${item.kind}-${item.id}`}>
                      <ItemButton item={item} onOpen={onOpen} />
                    </li>
                  ))}
                </ul>
                {hidden > 0 && (
                  <button
                    type="button"
                    className="cal-more"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(date);
                    }}
                  >
                    +{hidden} {hidden === 1 ? 'outro' : 'outros'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WeekGrid({
  anchor,
  today,
  byDate,
  history,
  onSelect,
  onOpen,
  onOpenHistory,
  onAdd,
}: GridProps) {
  return (
    <div className="cal-weekview">
      {weekDays(anchor).map((date) => {
        const items = byDate.get(date) ?? [];
        const done = history.get(date) ?? [];
        const classes = ['cal-col', date === today && 'is-today', date === anchor && 'is-selected']
          .filter(Boolean)
          .join(' ');
        return (
          <section key={date} className={classes} aria-label={formatWeekdayDate(date)}>
            <header className="cal-col-head">
              <button
                type="button"
                className="cal-col-date"
                aria-pressed={date === anchor}
                onClick={() => onSelect(date)}
              >
                <span>{WEEKDAYS[(parseLocalDate(date).getDay() + 6) % 7]}</span>
                <strong>{Number(date.slice(8))}</strong>
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`Nova tarefa em ${formatWeekdayDate(date)}`}
                onClick={() => onAdd(date)}
              >
                <Plus size={14} aria-hidden />
              </button>
            </header>
            {items.length === 0 && done.length === 0 && (
              <p className="cal-empty">{date < today ? 'Nada registrado' : 'Livre'}</p>
            )}
            {items.length > 0 && (
              <ul className="cal-items">
                {items.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <ItemButton item={item} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            )}
            {done.length > 0 && (
              <>
                <p className="cal-sub">Feito</p>
                <ul className="cal-items">
                  {done.map((item) => (
                    <li key={`${item.kind}-${item.id}`}>
                      <HistoryButton item={item} onOpen={onOpenHistory} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

function DayPanel({
  date,
  today,
  items,
  done,
  onOpen,
  onOpenHistory,
  onAdd,
}: {
  date: string;
  today: string;
  items: CalendarItem[];
  done: HistoryItem[];
  onOpen: (item: CalendarItem) => void;
  onOpenHistory: (item: HistoryItem) => void;
  onAdd: (date: string) => void;
}) {
  const past = date < today;
  return (
    <aside className="cal-panel" aria-label="Dia escolhido">
      <header className="cal-panel-head">
        <div>
          <h2>{date === today ? 'Hoje' : formatWeekdayDate(date)}</h2>
          <span className="muted">
            {countLabel(items.length)}
            {done.length > 0 && ` · ${doneLabel(done.length)}`}
          </span>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => onAdd(date)}>
          <Plus size={14} aria-hidden />
          Nova tarefa neste dia
        </button>
      </header>
      {items.length === 0 ? (
        (!past || done.length === 0) && (
          <p className="cal-empty">
            {past ? 'Nada marcado nem registrado neste dia.' : 'Nada marcado para este dia.'}
          </p>
        )
      ) : (
        <ul className="cal-items cal-panel-items">
          {items.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <ItemButton item={item} onOpen={onOpen} detailed />
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <section className="cal-history" aria-label="Feito neste dia">
          <h3 className="cal-sub">{date === today ? 'Feito hoje' : 'Feito neste dia'}</h3>
          <ul className="cal-items cal-panel-items">
            {done.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <HistoryButton item={item} onOpen={onOpenHistory} detailed />
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}

function ItemButton({
  item,
  onOpen,
  detailed = false,
}: {
  item: CalendarItem;
  onOpen: (item: CalendarItem) => void;
  detailed?: boolean;
}) {
  const classes = [
    'cal-item',
    item.done && 'is-done',
    item.late && 'is-late',
    (item.kind === 'application' || item.kind === 'phase') && 'is-application',
  ]
    .filter(Boolean)
    .join(' ');
  const kindLabel =
    item.kind === 'application'
      ? 'Prazo da vaga'
      : item.kind === 'phase'
        ? 'Processo seletivo'
        : COLOR_LABELS[item.category];
  const state = item.done
    ? ', concluída'
    : item.missed
      ? ', não feita'
      : item.late
        ? ', atrasada'
        : '';
  return (
    <button
      type="button"
      className={classes}
      style={{ '--dot': CALENDAR_COLOR[item.category] } as CSSProperties}
      title={`${kindLabel}: ${item.title}${item.time ? ` às ${item.time}` : ''}`}
      aria-label={`${kindLabel}: ${item.title}${item.time ? `, ${item.time}` : ''}${state}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(item);
      }}
    >
      {item.kind === 'application' ? (
        <Briefcase size={11} className="cal-item-icon" aria-hidden />
      ) : item.kind === 'phase' ? (
        <ListChecks size={11} className="cal-item-icon" aria-hidden />
      ) : item.kind === 'assessment' ? (
        <School size={11} className="cal-item-icon" aria-hidden />
      ) : (
        <span className="dot" aria-hidden />
      )}
      {item.time && <span className="cal-item-time">{item.time}</span>}
      <span className="cal-item-title">{item.title}</span>
      {detailed && (
        <span className="cal-item-kind">
          {item.missed ? 'Não feita' : item.late ? 'Atrasada' : item.done ? 'Concluída' : kindLabel}
        </span>
      )}
    </button>
  );
}

function HistoryButton({
  item,
  onOpen,
  detailed = false,
}: {
  item: HistoryItem;
  onOpen: (item: HistoryItem) => void;
  detailed?: boolean;
}) {
  const label = historyLabel(item);
  return (
    <button
      type="button"
      className={`cal-item cal-history-item${item.late ? ' is-late-done' : ''}`}
      style={{ '--dot': CALENDAR_COLOR[item.category] } as CSSProperties}
      title={`${label}: ${item.title}${item.time ? ` às ${item.time}` : ''}`}
      aria-label={`${label}: ${item.title}${item.time ? `, ${item.time}` : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(item);
      }}
    >
      <Check size={11} className="cal-item-icon" aria-hidden />
      {detailed && item.time && <span className="cal-item-time">{item.time}</span>}
      <span className="cal-item-title">{item.title}</span>
      {detailed && <span className="cal-item-kind">{label}</span>}
    </button>
  );
}

function doneLabel(n: number): string {
  return n === 1 ? '1 feito' : `${n} feitos`;
}

function countLabel(n: number): string {
  if (n === 0) return 'nada marcado';
  return n === 1 ? '1 item' : `${n} itens`;
}
