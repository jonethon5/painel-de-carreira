import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Fragment } from 'react';
import { formatWeekdayDate, parseLocalDate } from '../../domain/dates';
import { commitLevel, type CommitCalendar, type CommitDay } from '../../domain/projects';

const plural = (n: number) => `${n} commit${n === 1 ? '' : 's'}`;

function describe(day: CommitDay, showProjects: boolean): string {
  if (day.total === 0) return `${formatWeekdayDate(day.date)}: nenhum commit`;
  const detail =
    showProjects && day.projects.length > 0
      ? ` (${day.projects.map((p) => `${p.name}: ${p.count}`).join(', ')})`
      : '';
  return `${formatWeekdayDate(day.date)}: ${plural(day.total)}${detail}`;
}

/** Mês a mostrar em cima da coluna: só na semana em que o mês começa. */
function monthLabel(week: CommitDay[]): string {
  const first = week.find((d) => d.date.endsWith('-01'));
  return first ? format(parseLocalDate(first.date), 'MMM', { locale: ptBR }) : '';
}

const ROW_LABELS = ['seg', '', 'qua', '', 'sex', '', ''];

/** Quadriculado do último ano, como o do GitHub: cada quadrado é um dia. */
export function CommitHeatmap({
  calendar,
  today,
  title = 'Commits no último ano',
  showProjects = true,
}: {
  calendar: CommitCalendar;
  today: string;
  title?: string;
  /** Mostra, ao passar o mouse, quantos commits cada projeto teve no dia. */
  showProjects?: boolean;
}) {
  const { weeks, activeDays, total } = calendar;
  return (
    <section className="dash-card commit-heatmap" aria-label={title}>
      <h2 className="dash-card-title">
        {title}
        <span className="muted">
          {plural(total)} · {activeDays} {activeDays === 1 ? 'dia ativo' : 'dias ativos'}
        </span>
      </h2>
      <div className="heatmap-scroll">
        <div
          className="heatmap"
          role="img"
          aria-label={`${title}: ${plural(total)} em ${activeDays} ${activeDays === 1 ? 'dia' : 'dias'}.`}
          style={{ gridTemplateColumns: `auto repeat(${weeks.length}, minmax(10px, 16px))` }}
        >
          <span />
          {weeks.map((week, i) => (
            <span key={`m-${week[0]?.date ?? i}`} className="heatmap-month">
              {monthLabel(week)}
            </span>
          ))}
          {ROW_LABELS.map((label, row) => (
            <Fragment key={row}>
              <span className="heatmap-day">{label}</span>
              {weeks.map((week) => {
                const day = week[row];
                if (!day) return null;
                if (day.date > today) return <span key={day.date} />;
                return (
                  <span
                    key={day.date}
                    className="heatmap-cell"
                    data-level={commitLevel(day.total)}
                    data-today={day.date === today || undefined}
                    title={describe(day, showProjects)}
                  />
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      <div className="heatmap-legend" aria-hidden>
        <span>Commits dos repositórios ligados, pela data de cada commit</span>
        <span className="heatmap-scale">
          menos
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className="heatmap-cell" data-level={level} />
          ))}
          mais
        </span>
      </div>
    </section>
  );
}
