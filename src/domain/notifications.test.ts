import { describe, expect, it } from 'vitest';
import { at } from '../test/factories';
import type { DeadlineItem } from './alerts';
import { dueNotifications, pruneNotified, reminderKey } from './notifications';

const item = (id: string, when: string): DeadlineItem => ({
  kind: 'task',
  id,
  title: id,
  date: when.slice(0, 10),
  time: when.slice(11, 16),
  at: at(when),
  category: 'study',
});

describe('avisos do navegador', () => {
  const prova = item('prova', '2026-12-19T22:00:00');

  it('avisa quando chega a hora de um lembrete', () => {
    expect(dueNotifications([prova], [60, 1440], at('2026-12-19T20:00:00'), new Set())).toEqual([
      { item: prova, keys: [reminderKey(prova, 1440)] },
    ]);
    expect(
      dueNotifications([prova], [60, 1440], at('2026-12-19T21:10:00'), new Set()),
    ).toHaveLength(1);
  });

  it('não repete o que já avisou e avisa de novo no lembrete seguinte', () => {
    const once = new Set([reminderKey(prova, 1440)]);
    expect(dueNotifications([prova], [60, 1440], at('2026-12-19T20:00:00'), once)).toEqual([]);
    expect(dueNotifications([prova], [60, 1440], at('2026-12-19T21:10:00'), once)[0]?.keys).toEqual(
      [reminderKey(prova, 60), reminderKey(prova, 1440)],
    );
  });

  it('não avisa o que ainda está longe nem o que já venceu', () => {
    expect(dueNotifications([prova], [60], at('2026-12-19T12:00:00'), new Set())).toEqual([]);
    expect(dueNotifications([prova], [60], at('2026-12-19T22:30:00'), new Set())).toEqual([]);
  });

  it('esquece os avisos de prazos antigos', () => {
    const old = reminderKey(item('velha', '2026-12-01T10:00:00'), 60);
    const recent = reminderKey(prova, 60);
    expect(pruneNotified([old, recent], at('2026-12-19T12:00:00'))).toEqual([recent]);
  });
});
