import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { formatWeekdayDate, parseLocalDate } from '../../domain/dates';
import { activityLevel, type ActivityCalendar, type ActivityDay } from '../../domain/insights';

function describe(day: ActivityDay): string {
  const parts = [
    day.applications && `${day.applications} candidatura${day.applications === 1 ? '' : 's'}`,
    day.tasks && `${day.tasks} tarefa${day.tasks === 1 ? '' : 's'}`,
    day.reviews && `${day.reviews} revis${day.reviews === 1 ? 'ão' : 'ões'}`,
    day.mistakes &&
      `${day.mistakes} erro${day.mistakes === 1 ? '' : 's'} anotado${day.mistakes === 1 ? '' : 's'}`,
  ].filter(Boolean);
  return `${formatWeekdayDate(day.date)}: ${parts.length ? parts.join(', ') : 'nada'}`;
}

/** Mês a mostrar em cima da coluna: só na semana em que o mês começa. */
function monthLabel(week: ActivityDay[]): string {
  const first = week.find((d) => d.date.endsWith('-01'));
  return first ? format(parseLocalDate(first.date), 'MMM', { locale: ptBR }) : '';
}

const ROW_LABELS = ['seg', '', 'qua', '', 'sex', '', ''];

/** Quadriculado do último ano: cada quadrado é um dia, mais escuro quanto mais você fez. */
export function ActivityCard({ calendar, today }: { calendar: ActivityCalendar; today: string }) {
  const { weeks, activeDays } = calendar;
  return (
    <section className="dash-card">
      <h2 className="dash-card-title">
        Atividade no último ano
        <span className="muted">
          {activeDays} {activeDays === 1 ? 'dia ativo' : 'dias ativos'}
        </span>
      </h2>
      <div className="heatmap-scroll">
        <div
          className="heatmap"
          role="img"
          aria-label={`Atividade nas últimas ${weeks.length} semanas: ${activeDays} dias com candidaturas, tarefas, revisões ou erros anotados.`}
          style={{ gridTemplateColumns: `auto repeat(${weeks.length}, minmax(10px, 1fr))` }}
        >
          <span />
          {weeks.map((week, i) => (
            <span key={`m-${week[0]?.date ?? i}`} className="heatmap-month">
              {monthLabel(week)}
            </span>
          ))}
          {ROW_LABELS.map((label, row) => (
            <Row key={row} label={label} row={row} weeks={weeks} today={today} />
          ))}
        </div>
      </div>
      <div className="heatmap-legend" aria-hidden>
        <span>Candidaturas, tarefas feitas, revisões e erros anotados</span>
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

function Row({
  label,
  row,
  weeks,
  today,
}: {
  label: string;
  row: number;
  weeks: ActivityDay[][];
  today: string;
}) {
  return (
    <>
      <span className="heatmap-day">{label}</span>
      {weeks.map((week) => {
        const day = week[row];
        if (!day) return null;
        if (day.date > today) return <span key={day.date} />;
        return (
          <span
            key={day.date}
            className="heatmap-cell"
            data-level={activityLevel(day.total)}
            data-today={day.date === today || undefined}
            title={describe(day)}
          />
        );
      })}
    </>
  );
}
