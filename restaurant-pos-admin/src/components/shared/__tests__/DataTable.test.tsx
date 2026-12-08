import { DataTable } from '@/components/shared/DataTable.js';
import type { ColumnDef } from '@tanstack/react-table';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

interface RowItem {
  id: string;
  name: string;
}

const columns: ColumnDef<RowItem>[] = [{ accessorKey: 'name', header: 'Name' }];

describe('DataTable', () => {
  it('renders semantic table headers, caption, and pagination callbacks', async () => {
    const onPageChange = vi.fn();

    render(
      <DataTable
        caption="Businesses list"
        columns={columns}
        data={[{ id: '1', name: 'Spice Garden' }]}
        meta={{ total: 25, page: 1, limit: 20, totalPages: 2 }}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByRole('region', { name: 'Businesses list' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByText('Spice Garden')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('renders empty state when data array is empty', () => {
    render(
      <DataTable caption="Empty table" columns={columns} data={[]} emptyTitle="No outlets found" />,
    );
    expect(screen.getByText('No outlets found')).toBeInTheDocument();
  });
});
