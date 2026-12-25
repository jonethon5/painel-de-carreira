import { describe, expect, it } from 'vitest';
import { makeApplication } from '../test/factories';
import { wasApplied } from './applications';

const at = '2026-12-01T12:00:00.000Z';

describe('candidatura enviada', () => {
  it('com data de envio, ou que já esteve em Aplicada ou Teste/Entrevista', () => {
    expect(wasApplied(makeApplication())).toBe(true);
    expect(wasApplied(makeApplication({ status: 'interview', appliedDate: undefined }))).toBe(true);
    expect(
      wasApplied(
        makeApplication({
          status: 'closed',
          closeReason: 'position_closed',
          appliedDate: undefined,
          statusHistory: [
            { status: 'applied', at },
            { status: 'closed', at },
          ],
        }),
      ),
    ).toBe(true);
    expect(wasApplied(makeApplication({ status: 'to_apply', appliedDate: undefined }))).toBe(false);
  });

  it('cadastrada já encerrada, sem data: conta se o motivo só existe depois de enviar', () => {
    const closed = (
      closeReason: NonNullable<Parameters<typeof makeApplication>[0]>['closeReason'],
    ) => makeApplication({ status: 'closed', closeReason, appliedDate: undefined });
    expect(wasApplied(closed('no_response'))).toBe(true);
    expect(wasApplied(closed('rejected'))).toBe(true);
    expect(wasApplied(closed('more_experience'))).toBe(true);
    expect(wasApplied(closed('gave_up'))).toBe(false);
    expect(wasApplied(closed('position_closed'))).toBe(false);
  });

  it('encerrada de "A aplicar" porque a vaga exige formação: você não chegou a enviar', () => {
    expect(
      wasApplied(
        makeApplication({
          status: 'closed',
          closeReason: 'graduation_required',
          appliedDate: undefined,
          statusHistory: [
            { status: 'to_apply', at },
            { status: 'closed', at },
          ],
        }),
      ),
    ).toBe(false);
  });
});
