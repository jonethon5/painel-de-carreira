import { describe, expect, it } from 'vitest';
import { at } from '../test/factories';
import {
  addDaysToLocalDate,
  daysBetween,
  deadlineInstant,
  formatDeadline,
  lastNDays,
  monthGrid,
  toLocalDate,
  weekDays,
  weekStart,
} from './dates';

describe('datas locais', () => {
  it('usa o dia local, não o dia em UTC', () => {
    // 22h em São Paulo já é dia seguinte em UTC.
    expect(toLocalDate(at('2026-12-19T22:30:00'))).toBe('2026-12-19');
  });

  it('soma dias atravessando mês e ano', () => {
    expect(addDaysToLocalDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysToLocalDate('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('calcula a diferença em dias de calendário', () => {
    expect(daysBetween('2026-12-19', '2026-12-26')).toBe(7);
    expect(daysBetween('2026-12-19', '2026-12-18')).toBe(-1);
  });

  it('prazo sem hora vence no fim do dia; com hora, na hora informada', () => {
    expect(deadlineInstant('2026-12-19').getTime()).toBe(at('2026-12-19T23:59:59.999').getTime());
    expect(deadlineInstant('2026-12-19', '14:30').getTime()).toBe(
      at('2026-12-19T14:30:00').getTime(),
    );
  });

  it('lista os últimos n dias em ordem', () => {
    expect(lastNDays('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('semana começa na segunda-feira', () => {
    // 19/12/2026 é sábado.
    expect(weekStart('2026-12-19')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekDays('2026-12-19')).toHaveLength(7);
  });

  it('a grade do mês fecha semanas completas', () => {
    const grid = monthGrid(2026, 11); // dezembro de 2026
    expect(grid[0]?.[0]).toBe('2026-11-30');
    expect(grid.at(-1)?.at(-1)).toBe('2027-01-03');
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid.flat()).toContain('2026-12-31');
  });

  it('formata prazos relativos', () => {
    expect(formatDeadline('2026-12-19', '09:00', '2026-12-19')).toBe('Hoje 09:00');
    expect(formatDeadline('2026-12-20', undefined, '2026-12-19')).toBe('Amanhã');
    expect(formatDeadline('2026-12-25', undefined, '2026-12-19')).toBe('25/12');
  });
});
