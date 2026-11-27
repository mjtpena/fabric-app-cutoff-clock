import { useCallback, useMemo, useState } from 'react';
import { CalendarOff, Trash2 } from 'lucide-react';
import { useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Card,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import { addBlackout, deleteBlackout, loadCutoffData } from '../domain/cutoff';
import { addUtcDays, formatShortDate, toDayKey } from '../domain/rules';
import type { Schema } from '../model';

export function AlmanacPage() {
  const { store, me } = useApp<Schema>();
  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);

  const services = state.data?.services ?? [];
  const blackouts = state.data?.blackouts ?? [];
  const todayKey = state.data?.todayKey ?? toDayKey(new Date());
  const svcById = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);

  const [serviceId, setServiceId] = useState('all');
  const [dayKey, setDayKey] = useState(() => addUtcDays(todayKey, 5));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await addBlackout(
        store,
        {
          serviceId: serviceId === 'all' ? null : serviceId,
          dayKey,
          reason,
        },
        me,
      );
      setToast(`Added blackout on ${formatShortDate(dayKey)}.`);
      setReason('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add blackout.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(id: string) {
    setError(null);
    try {
      await deleteBlackout(store, id, me);
      setToast('Blackout removed.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove blackout.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Almanac" subtitle="Carrier and network blackout dates that pause dispatch and shift last ship days earlier." />

      <DataState state={state} isEmpty={(d) => d.services.length === 0}>
        {() => (
          <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
            <Card>
              <form onSubmit={handleAdd} className="space-y-4">
                <Field label="Scope" htmlFor="alm-svc">
                  <Select id="alm-svc" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                    <option value="all">All carrier services (network-wide)</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.serviceName}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Blackout date" htmlFor="alm-day" required>
                  <Input id="alm-day" type="date" value={dayKey} onChange={(e) => setDayKey(e.target.value)} />
                </Field>
                <Field label="Reason" htmlFor="alm-reason" required counter={{ value: reason.length, max: 100 }}>
                  <Input
                    id="alm-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Regional hub storm hold"
                  />
                </Field>
                {error && <InlineError error={error} />}
                <Button type="submit" variant="primary" busy={busy} icon={<CalendarOff className="h-4 w-4" />} className="w-full">
                  Add blackout day
                </Button>
              </form>
            </Card>

            <Section title="Active blackout calendar">
              <TableWrap label="Carrier blackout days">
                <Table>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      <Th>Scope</Th>
                      <Th>Reason</Th>
                      <Th>Action</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {blackouts.map((b) => {
                      const svc = b.serviceId ? svcById.get(b.serviceId) : null;
                      const canDel = me.isAdmin || b.ownerSub === me.sub;
                      return (
                        <Tr key={b.id}>
                          <Td className="font-mono text-xs">{formatShortDate(b.day)}</Td>
                          <Td>
                            {svc ? (
                              <Badge tone="warn">{svc.code}</Badge>
                            ) : (
                              <Badge tone="bad">All services</Badge>
                            )}
                          </Td>
                          <Td>{b.reason}</Td>
                          <Td>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={!canDel}
                              icon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => handleRemove(b.id)}
                            >
                              Remove
                            </Button>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>
          </div>
        )}
      </DataState>

      {toast && <Toast message={toast} tone="ok" onDone={() => setToast(null)} />}
    </div>
  );
}
