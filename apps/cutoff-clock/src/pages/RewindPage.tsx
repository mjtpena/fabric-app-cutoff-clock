import { useCallback, useMemo, useState } from 'react';
import { useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  DataState,
  FilterSelect,
  PageHeader,
  Table,
  TableWrap,
  Td,
  Th,
  Toolbar,
  Tr,
  type Tone,
} from '@x10/shared/ui';

import { loadCutoffData } from '../domain/cutoff';
import { formatShortDateTime } from '../domain/rules';
import type { PromiseStatus, Schema } from '../model';

const statusTone: Record<PromiseStatus, Tone> = {
  published: 'ok',
  pending: 'warn',
  draft: 'neutral',
  superseded: 'neutral',
};

export function RewindPage() {
  const { store } = useApp<Schema>();
  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);

  const [status, setStatus] = useState<'all' | PromiseStatus>('all');
  const promises = state.data?.promises ?? [];
  const schedById = useMemo(
    () => new Map((state.data?.schedules ?? []).map((s) => [s.service.id, s])),
    [state.data?.schedules],
  );

  const filtered = useMemo(
    () => (status === 'all' ? promises : promises.filter((p) => p.status === status)),
    [promises, status],
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Rewind" subtitle="Audit history of draft, pending, published, and superseded delivery promises." />

      <DataState state={state} isEmpty={(d) => d.promises.length === 0}>
        {() => (
          <>
            <Toolbar>
              <FilterSelect
                label="Status"
                value={status}
                onChange={(v) => setStatus(v as 'all' | PromiseStatus)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'published', label: 'Published' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'superseded', label: 'Superseded' },
                ]}
              />
            </Toolbar>

            <TableWrap label="Promise history">
              <Table stickyHeader>
                <thead>
                  <tr>
                    <Th>Service</Th>
                    <Th>Order-by (DC)</Th>
                    <Th>Status</Th>
                    <Th>Banner copy</Th>
                    <Th>Author</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const sched = schedById.get(p.serviceId);
                    const drifted = p.status === 'published' && sched?.isDrifted;
                    return (
                      <Tr key={p.id}>
                        <Td className="font-mono text-xs">{sched?.service.code ?? '—'}</Td>
                        <Td className="font-mono text-xs">{formatShortDateTime(p.orderByAt, 0)}</Td>
                        <Td>
                          <div className="flex items-center gap-1.5">
                            <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                            {drifted && <Badge tone="bad">Drifted</Badge>}
                          </div>
                        </Td>
                        <Td>
                          <div className="text-sm">{p.bannerText}</div>
                          {p.note && <div className="text-xs text-muted">{p.note}</div>}
                        </Td>
                        <Td muted>{p.createdByName}</Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          </>
        )}
      </DataState>
    </div>
  );
}
