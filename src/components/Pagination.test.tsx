import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Kanban } from './Kanban';
import { Pagination } from './Pagination';
import { usePagination } from './usePagination';

const items = Array.from({ length: 60 }, (_, i) => ({ id: `t${i + 1}`, title: `Item ${i + 1}` }));

function List({ filterKey = '' }: { filterKey?: string }) {
  const paged = usePagination(items, filterKey);
  return (
    <>
      <ul>
        {paged.items.map((item) => (
          <li key={item.id}>{item.title}</li>
        ))}
      </ul>
      <Pagination {...paged} onPage={paged.setPage} onSize={paged.setSize} noun="itens" />
    </>
  );
}

function FilteredList() {
  const [key, setKey] = useState('a');
  return (
    <>
      <button type="button" onClick={() => setKey('b')}>
        filtrar
      </button>
      <List filterKey={key} />
    </>
  );
}

describe('paginação', () => {
  beforeEach(() => localStorage.clear());

  it('mostra 25 por página e navega', async () => {
    const user = userEvent.setup();
    render(<List />);
    expect(screen.getAllByRole('listitem')).toHaveLength(25);
    expect(screen.getByText('1–25 de 60 itens')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(screen.getByText('Item 26')).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
  });

  it('trocar itens por página volta para a 1 e fica guardado', async () => {
    const user = userEvent.setup();
    render(<List />);
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await user.selectOptions(screen.getByRole('combobox'), '50');
    expect(screen.getAllByRole('listitem')).toHaveLength(50);
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    expect(localStorage.getItem('painel-itens-por-pagina')).toBe('50');
  });

  it('mudar o filtro volta para a página 1', async () => {
    const user = userEvent.setup();
    render(<FilteredList />);
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'filtrar' }));
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
  });

  it('lista curta mostra o rodapé com uma página só', () => {
    render(
      <Pagination
        page={1}
        pages={1}
        total={10}
        from={1}
        to={10}
        size={25}
        onPage={() => {}}
        onSize={() => {}}
        noun="itens"
      />,
    );
    expect(screen.getByText('1–10 de 10 itens')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
  });
});

describe('quadro: ver mais por coluna', () => {
  it('mostra 20 cartões e libera mais a cada clique', async () => {
    const user = userEvent.setup();
    render(
      <Kanban
        label="Quadro"
        columns={[{ id: 'todo', label: 'A fazer', icon: 'todo' }]}
        items={items.slice(0, 45)}
        getColumn={() => 'todo' as const}
        onMove={() => {}}
        renderCard={(item) => <p>{item.title}</p>}
      />,
    );
    expect(screen.getAllByText(/^Item \d+$/)).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Ver mais 20 de 25' }));
    expect(screen.getAllByText(/^Item \d+$/)).toHaveLength(40);
    await user.click(screen.getByRole('button', { name: 'Ver mais 5 de 5' }));
    expect(screen.getAllByText(/^Item \d+$/)).toHaveLength(45);
    await user.click(screen.getByRole('button', { name: 'Mostrar menos' }));
    expect(screen.getAllByText(/^Item \d+$/)).toHaveLength(20);
  });
});
