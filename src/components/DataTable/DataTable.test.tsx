import { useState, type JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NetworkContext } from '@/contexts/NetworkContext';
import { act, fireEvent, render, screen } from '@/test-utils';
import { gloasNetwork } from '@/test-utils/handlers';

import { DataTable } from './DataTable';

interface Row {
  id: number;
  score: number;
}

/** Ids 1 to `count`, whose scores run the other way */
const numbered = (count: number, bonus = 0): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, score: count - i + bonus }));

function Toggle({ id }: { id: number }): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
      Row {id}
    </button>
  );
}

// The columns are made anew on every render, as most tables do
const table = (
  data: Row[],
  props: { resetKey?: string; isLoading?: boolean } = {},
  network = 'mainnet'
): JSX.Element => (
  <NetworkContext
    value={{
      currentNetwork: { ...gloasNetwork, name: network },
      networks: [],
      isLoading: false,
      setCurrentNetwork: vi.fn(),
    }}
  >
    <DataTable
      data={data}
      columns={[
        { id: 'id', header: 'Id', accessorKey: 'id', cell: ({ row }) => <Toggle id={row.original.id} /> },
        { id: 'score', header: 'Score', accessorKey: 'score', sortDescFirst: false },
      ]}
      pageSize={10}
      getRowId={row => String(row.id)}
      {...props}
    />
  </NetworkContext>
);

const ids = (): number[] =>
  screen.queryAllByRole('button', { name: /^Row / }).map(b => Number(b.textContent?.slice(4)));
/** The table library changes the page a moment after the render that made it */
const settle = (): Promise<void> => act(async () => {});
const goNext = (): void => void fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

describe('DataTable', () => {
  it('keeps its page, its sorting and what is open in a row when the data changes', async () => {
    const { rerender } = render(table(numbered(35)));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Score' }));
    goNext();
    expect(ids()).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
    const row = screen.getByRole('button', { name: 'Row 20' });
    fireEvent.click(row);

    rerender(table([...numbered(35, 1), { id: 99, score: 0 }]));

    await settle();
    expect(ids()).toEqual([26, 25, 24, 23, 22, 21, 20, 19, 18, 17]);
    expect(screen.getByRole('button', { name: 'Row 20' })).toBe(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
  });

  it('goes to the last page when its page no longer exists', async () => {
    const { rerender } = render(table(numbered(35)));
    await settle();
    goNext();
    goNext();
    goNext();
    expect(ids()).toEqual([31, 32, 33, 34, 35]);

    rerender(table([], { isLoading: true }));

    await settle();
    rerender(table(numbered(35)));
    await settle();
    expect(ids()).toEqual([31, 32, 33, 34, 35]);

    rerender(table(numbered(12)));

    await settle();
    expect(ids()).toEqual([11, 12]);
    rerender(table(numbered(10)));
    await settle();
    expect(ids()).toHaveLength(10);
  });

  it('goes back to the first page when the reader sorts, searches, picks other rows or switches network', async () => {
    const { rerender } = render(table(numbered(35), { resetKey: 'all' }));
    await settle();
    const expectFirstPage = (first: number): void => {
      expect(ids()[0]).toBe(first);
      goNext();
      expect(ids()[0]).not.toBe(first);
    };
    goNext();
    fireEvent.click(screen.getByRole('button', { name: 'Score' }));
    expectFirstPage(35);
    fireEvent.change(screen.getByPlaceholderText('Search...'), { target: { value: '3' } });
    expectFirstPage(35);
    rerender(table(numbered(35), { resetKey: 'other' }));
    await settle();
    expectFirstPage(35);
    rerender(table(numbered(35), { resetKey: 'other' }, 'hoodi'));
    await settle();
    expectFirstPage(35);
  });
});
