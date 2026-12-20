import { describe, expect, it } from 'vitest';
import { at } from '../test/factories';
import type { DeadlineItem } from './alerts';
import { buildIcs, escapeIcsText, exportableDeadlines, foldIcsLine } from './ics';

const now = new Date('2026-12-19T15:00:00.000Z');

const timed: DeadlineItem = {
  kind: 'assessment',
  id: 'a1',
  title: 'Prova Objetiva · Web',
  date: '2027-01-18',
  time: '22:00',
  at: at('2027-01-18T22:00:00'),
  category: 'college',
};

const allDay: DeadlineItem = {
  kind: 'task',
  id: 't1',
  title: 'Estudar Streams, lambdas; e Optional',
  date: '2026-12-21',
  at: at('2026-12-21T23:59:59.999'),
  category: 'study',
};

describe('arquivo .ics', () => {
  const ics = buildIcs([timed, allDay], { reminders: [60, 1440], now });
  const lines = ics.split('\r\n');

  it('tem o envelope do calendário e termina com CRLF', () => {
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2);
  });

  it('usa um id fixo por prazo, para reimportar sem duplicar', () => {
    expect(lines).toContain('UID:assessment-a1@painel-de-carreira');
    expect(lines).toContain('UID:task-t1@painel-de-carreira');
  });

  it('prazo com hora vira evento em UTC, com lembretes antes do prazo', () => {
    // 22:00 em São Paulo (UTC-3) é 01:00 UTC do dia seguinte.
    expect(lines).toContain('DTSTART:20270119T010000Z');
    expect(lines).toContain('DTEND:20270119T013000Z');
    expect(lines).toContain('TRIGGER:-PT60M');
    expect(lines).toContain('TRIGGER:-PT1440M');
  });

  it('prazo sem hora vira evento de dia inteiro, com lembretes a partir das 9h', () => {
    expect(lines).toContain('DTSTART;VALUE=DATE:20261221');
    expect(lines).toContain('DTEND;VALUE=DATE:20261222');
    // 1h antes das 9h = 8h do dia; 1 dia antes das 9h = 9h da véspera.
    expect(lines).toContain('TRIGGER:PT480M');
    expect(lines).toContain('TRIGGER:-PT900M');
  });

  it('escapa vírgula, ponto e vírgula, barra e quebra de linha', () => {
    expect(lines).toContain('SUMMARY:Prazo: Estudar Streams\\, lambdas\\; e Optional');
    expect(escapeIcsText('a\\b\nc')).toBe('a\\\\b\\nc');
  });
});

describe('dobra de linhas longas', () => {
  it('quebra em 75 bytes sem cortar acentos', () => {
    const line = `SUMMARY:${'ação '.repeat(30)}`;
    const folded = foldIcsLine(line);
    const parts = folded.split('\r\n');
    const encoder = new TextEncoder();
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => encoder.encode(p).length <= 75)).toBe(true);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(line);
  });

  it('deixa linhas curtas como estão', () => {
    expect(foldIcsLine('VERSION:2.0')).toBe('VERSION:2.0');
  });
});

describe('o que vai para o .ics', () => {
  it('leva de hoje em diante, sem os atrasados', () => {
    const late = { ...allDay, id: 'old', date: '2026-12-10' };
    expect(exportableDeadlines([late, allDay, timed], '2026-12-19').map((i) => i.id)).toEqual([
      't1',
      'a1',
    ]);
  });
});
