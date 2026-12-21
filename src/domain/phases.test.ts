import { describe, expect, it } from 'vitest';
import { makeApplication } from '../test/factories';
import { openDeadlines } from './alerts';
import { withProcessLists } from './applications';
import { calendarItems } from './calendar';
import {
  becameRejected,
  currentPhase,
  currentPhaseLabel,
  movePhase,
  newPhase,
  phaseDates,
  removeById,
  reorderPhase,
  updateById,
  waitingOnOffer,
} from './phases';
import type { ApplicationPhase } from './types';

const phase = (id: string, status: ApplicationPhase['status'], name = id): ApplicationPhase => ({
  id,
  name,
  status,
});

describe('fases: adicionar, reordenar e remover', () => {
  const list = [phase('a', 'done'), phase('b', 'pending'), phase('c', 'pending')];

  it('nova fase começa Pendente, com id próprio', () => {
    const added = [...list, newPhase('Teste técnico', 'd')];
    expect(added.at(-1)).toEqual({ id: 'd', name: 'Teste técnico', status: 'pending' });
    expect(newPhase().id).not.toBe(newPhase().id);
  });

  it('sobe e desce pelas setas, sem sair da lista', () => {
    expect(movePhase(list, 1, -1).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(movePhase(list, 1, 1).map((p) => p.id)).toEqual(['a', 'c', 'b']);
    expect(movePhase(list, 0, -1).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(movePhase(list, 2, 1).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('arrastar leva de uma posição para outra', () => {
    expect(reorderPhase(list, 0, 2).map((p) => p.id)).toEqual(['b', 'c', 'a']);
    expect(reorderPhase(list, 2, 0).map((p) => p.id)).toEqual(['c', 'a', 'b']);
    expect(reorderPhase(list, 0, 9).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('remove e edita pelo id, sem mexer no original', () => {
    expect(removeById(list, 'b').map((p) => p.id)).toEqual(['a', 'c']);
    expect(updateById(list, 'c', { status: 'scheduled' })[2]?.status).toBe('scheduled');
    expect(list[2]?.status).toBe('pending');
  });
});

describe('fase atual', () => {
  it('é a primeira que não está Feita nem Aprovada', () => {
    const list = [
      phase('a', 'done'),
      phase('b', 'approved'),
      phase('c', 'waiting', 'Entrevista técnica'),
      phase('d', 'pending'),
    ];
    expect(currentPhase(list)).toMatchObject({ position: 3, total: 4, passed: 2, complete: false });
    expect(currentPhase(list)?.phase?.name).toBe('Entrevista técnica');
    expect(currentPhaseLabel(list)).toBe('Fase atual: 3 de 4');
  });

  it('reprovada continua sendo a fase atual', () => {
    expect(currentPhaseLabel([phase('a', 'done'), phase('b', 'rejected')])).toBe(
      'Fase atual: 2 de 2',
    );
  });

  it('sem fases não mostra nada; todas vencidas mostra concluídas', () => {
    expect(currentPhase([])).toBeNull();
    expect(currentPhaseLabel([])).toBeNull();
    expect(currentPhaseLabel([phase('a', 'done'), phase('b', 'approved')])).toBe(
      'Todas as 2 fases concluídas',
    );
  });

  it('pergunta ao reprovar só quando muda para Reprovada', () => {
    expect(becameRejected('scheduled', 'rejected')).toBe(true);
    expect(becameRejected('rejected', 'rejected')).toBe(false);
    expect(becameRejected('pending', 'done')).toBe(false);
  });

  it('última fase Proposta e tudo vencido: espera a sua decisão', () => {
    expect(waitingOnOffer([phase('a', 'done'), phase('b', 'approved', 'Proposta')])).toBe(true);
    expect(waitingOnOffer([phase('a', 'done'), phase('b', 'pending', 'Proposta')])).toBe(false);
    expect(waitingOnOffer([phase('a', 'done'), phase('b', 'done', 'Entrevista')])).toBe(false);
    expect(waitingOnOffer([])).toBe(false);
  });
});

describe('migração de candidatura antiga', () => {
  it('ganha listas vazias de contatos e fases, sem criar fases sozinha', () => {
    const old = { id: 'x', company: 'Acme', status: 'interview' };
    expect(withProcessLists(old)).toEqual({ ...old, contacts: [], phases: [] });
  });

  it('não mexe em listas que já existem', () => {
    const phases = [phase('a', 'done')];
    expect(withProcessLists({ id: 'x', phases }).phases).toBe(phases);
  });
});

describe('datas das fases no Calendário e em Seus prazos', () => {
  const NOW = new Date('2026-12-19T15:00:00.000Z');
  const app = makeApplication({
    id: 'app-1',
    company: 'Acme',
    status: 'interview',
    phases: [
      { id: 'f1', name: 'Triagem do RH', status: 'done', date: '2026-12-10', time: '10:00' },
      {
        id: 'f2',
        name: 'Teste técnico',
        status: 'pending',
        deadlineDate: '2026-12-22',
        deadlineTime: '18:00',
      },
      {
        id: 'f3',
        name: 'Entrevista técnica',
        status: 'scheduled',
        date: '2026-12-23',
        time: '15:00',
      },
    ],
  });

  it('cada data vira um item, com id estável e a candidatura dona', () => {
    expect(phaseDates(app).map((d) => [d.key, d.title, d.type, d.done])).toEqual([
      ['app-1:f1:agenda', 'Acme: Triagem do RH', 'agenda', true],
      ['app-1:f2:prazo', 'Acme: Teste técnico (prazo)', 'prazo', false],
      ['app-1:f3:agenda', 'Acme: Entrevista técnica', 'agenda', false],
    ]);
  });

  it('aparecem no calendário; as feitas só com "mostrar concluídas"', () => {
    const items = calendarItems([app], [], { showDone: false, now: NOW });
    expect(items.map((i) => [i.kind, i.date, i.time, i.applicationId])).toEqual([
      ['phase', '2026-12-22', '18:00', 'app-1'],
      ['phase', '2026-12-23', '15:00', 'app-1'],
    ]);
    const all = calendarItems([app], [], { showDone: true, now: NOW });
    expect(all.find((i) => i.id === 'app-1:f1:agenda')).toMatchObject({ done: true });
  });

  it('entram em Seus prazos enquanto a fase e a candidatura estão abertas', () => {
    expect(openDeadlines([app], [], undefined, NOW).map((d) => d.id)).toEqual([
      'app-1:f2:prazo',
      'app-1:f3:agenda',
    ]);
    const closed = { ...app, status: 'closed' as const, closeReason: 'rejected' as const };
    expect(openDeadlines([closed], [], undefined, NOW)).toEqual([]);
  });
});
