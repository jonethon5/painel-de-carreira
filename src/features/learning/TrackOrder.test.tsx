import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../app/ConfirmProvider';
import { DataProvider } from '../../app/DataProvider';
import { ToastProvider } from '../../app/ToastProvider';
import { addDaysToLocalDate, toLocalDate } from '../../domain/dates';
import { newTopic } from '../../domain/learning';
import { CareerDatabase } from '../../storage/dexie/db';
import { DexieDataStore } from '../../storage/dexie/DexieDataStore';
import { LearningPage } from './LearningPage';
import { ReviewPage } from './ReviewPage';

vi.mock('../../components/Topbar', () => ({
  Topbar: ({ actions }: { actions?: ReactNode }) => <div>{actions}</div>,
}));

const today = toLocalDate(new Date());

function renderAt(store: DexieDataStore, path: string) {
  return render(
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/aprendizado" element={<LearningPage />} />
              <Route path="/aprendizado/revisao" element={<ReviewPage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>,
  );
}

describe('ordem das trilhas na Revisão de hoje', () => {
  it('a revisão divide o limite pela ordem, e Subir muda a divisão no próximo carregamento', async () => {
    const user = userEvent.setup();
    const store = new DexieDataStore(new CareerDatabase(`test-track-order-${Math.random()}`));
    const names = ['Java', 'SQL', 'Node'];
    for (const [order, name] of names.entries()) {
      const track = await store.tracks.create({ name, color: 'blue', order });
      for (let i = 0; i < 3; i += 1) {
        await store.topics.create({
          ...newTopic(track.id, `${name} ${i + 1}`, i),
          status: 'practicing',
          reviewDue: addDaysToLocalDate(today, -2 + i),
        });
      }
    }

    // Limite padrão de 5 tópicos, 3 trilhas: pesos 3, 2, 1 → 2 + 2 + 1.
    const review = renderAt(store, '/aprendizado/revisao');
    expect(
      await screen.findByText('Conta do dia — Tópicos: Java 2, SQL 2, Node 1'),
    ).toBeInTheDocument();
    expect(screen.getByText('Faltam 5 · 4 ficaram para amanhã')).toBeInTheDocument();
    review.unmount();

    const learning = renderAt(store, '/aprendizado');
    expect(await screen.findByLabelText('Posição 3 de 3 na Revisão de hoje')).toHaveTextContent(
      '3º',
    );
    expect(screen.getByRole('button', { name: 'Subir Java' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Subir Node' }));
    await user.click(await screen.findByRole('button', { name: 'Subir Node' }));
    await vi.waitFor(async () => {
      const tracks = await store.tracks.list();
      expect(tracks.sort((a, b) => a.order - b.order).map((t) => t.name)).toEqual([
        'Node',
        'Java',
        'SQL',
      ]);
    });
    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Subir Node' })).toBeDisabled(),
    );
    learning.unmount();

    renderAt(store, '/aprendizado/revisao');
    expect(
      await screen.findByText('Conta do dia — Tópicos: Node 2, Java 2, SQL 1'),
    ).toBeInTheDocument();
    // As datas marcadas não mudam: só a escolha de quem entra hoje.
    const dates = (await store.topics.list()).map((t) => t.reviewDue).sort();
    expect(dates.filter((d) => d !== undefined && d <= today)).toHaveLength(9);
  }, 20_000);
});
