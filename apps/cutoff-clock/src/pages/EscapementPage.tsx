import { useCallback, useMemo, useState } from 'react';
import { useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Card,
  DataState,
  Field,
  FilterSelect,
  InlineError,
  Input,
  PageHeader,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Toolbar,
  Tr,
} from '@x10/shared/ui';

import { FULL_AT, WARN_AT } from '../domain/config';
import { loadCutoffData, upsertCapacityDay } from '../domain/cutoff';
import { formatShortDate, toDayKey } from '../domain/rules';
import type { Schema } from '../model';

export function EscapementPage() {
  const { store } = useApp<Schema>();
  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);

  const services = state.data?.services ?? [];
  const capacities = state.data?.capacities ?? [];

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const activeServiceId = selectedServiceId || services[1]?.id || services[0]?.id || '';

  const [dayKey, setDayKey] = useState('');
  const [capacity, setCapacity] = useState('1200');
  const [booked, setBooked] = useState('1150');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const serviceDays = useMemo(
    () =>
      capacities
        .filter((c) => c.serviceId === activeServiceId)
        .sort((a, b) => a.day.localeCompare(b.day)),
    [capacities, activeServiceId],
  );

  const fullCount = useMemo(
    () => serviceDays.filter((c) => c.capacity > 0 && c.booked / c.capacity >= FULL_AT).length,
    [serviceDays],
  );
  const warnCount = useMemo(
    () => serviceDays.filter((c) => c.capacity > 0 && c.booked / c.capacity >= WARN_AT && c.booked / c.capacity < FULL_AT).length,
    [serviceDays],
  );

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    const targetDay = dayKey || (serviceDays[0] ? toDayKey(serviceDays[0].day) : '');
    if (!activeServiceId || !targetDay) return;
    setBusy(true);
    setError(null);
    try {
      await upsertCapacityDay(store, {
        serviceId: activeServiceId,
        dayKey: targetDay,
        capacity: Number(capacity),
        booked: Number(booked),
      });
      setToast(`Updated capacity for ${formatShortDate(targetDay)}.`);
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update capacity day.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Escapement" subtitle="Daily distribution-centre capacity calendar. Days at ≥95% automatically shift last ship dates earlier." />

      <DataState state={state} isEmpty={(d) => d.services.length === 0}>
        {() => (
          <>
            <Toolbar>
              <FilterSelect
                label="Service"
                value={activeServiceId}
                onChange={setSelectedServiceId}
                options={services.map((s) => ({ value: s.id, label: `${s.code} — ${s.serviceName}` }))}
              />
            </Toolbar>

            <StatStrip columns={3}>
              <Stat label="Tracked days" value={serviceDays.length} />
              <Stat label="Full days (≥95%)" value={fullCount} tone={fullCount > 0 ? 'bad' : 'ok'} />
              <Stat label="Tight days (85–94%)" value={warnCount} tone={warnCount > 0 ? 'warn' : 'ok'} />
            </StatStrip>

            <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
              <Card>
                <form onSubmit={handleUpdate} className="space-y-4">
                  <Field label="Day" htmlFor="esc-day" required>
                    <Select
                      id="esc-day"
                      value={dayKey || (serviceDays[0] ? toDayKey(serviceDays[0].day) : '')}
                      onChange={(e) => {
                        setDayKey(e.target.value);
                        const match = serviceDays.find((d) => toDayKey(d.day) === e.target.value);
                        if (match) {
                          setCapacity(String(match.capacity));
                          setBooked(String(match.booked));
                        }
                      }}
                    >
                      {serviceDays.map((d) => {
                        const k = toDayKey(d.day);
                        return (
                          <option key={d.id} value={k}>
                            {formatShortDate(k)} ({k})
                          </option>
                        );
                      })}
                    </Select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Capacity" htmlFor="esc-cap" required>
                      <Input id="esc-cap" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
                    </Field>
                    <Field label="Booked" htmlFor="esc-booked" required>
                      <Input id="esc-booked" type="number" min={0} value={booked} onChange={(e) => setBooked(e.target.value)} />
                    </Field>
                  </div>
                  {error && <InlineError error={error} />}
                  <Button type="submit" variant="primary" busy={busy} className="w-full">
                    Update day capacity
                  </Button>
                </form>
              </Card>

              <TableWrap label="21-day capacity schedule" maxHeight="520px">
                <Table density="compact" stickyHeader>
                  <thead>
                    <tr>
                      <Th>Day</Th>
                      <Th numeric>Booked</Th>
                      <Th numeric>Capacity</Th>
                      <Th numeric>Share</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {serviceDays.map((d) => {
                      const pct = d.capacity > 0 ? d.booked / d.capacity : 0;
                      const k = toDayKey(d.day);
                      return (
                        <Tr
                          key={d.id}
                          onClick={() => {
                            setDayKey(k);
                            setCapacity(String(d.capacity));
                            setBooked(String(d.booked));
                          }}
                        >
                          <Td className="font-mono text-xs">{formatShortDate(k)}</Td>
                          <Td numeric>{d.booked.toLocaleString()}</Td>
                          <Td numeric>{d.capacity.toLocaleString()}</Td>
                          <Td numeric>{(pct * 100).toFixed(1)}%</Td>
                          <Td>
                            {pct >= FULL_AT ? (
                              <Badge tone="bad">Full (≥95%)</Badge>
                            ) : pct >= WARN_AT ? (
                              <Badge tone="warn">Tight</Badge>
                            ) : (
                              <Badge tone="ok">Open</Badge>
                            )}
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </div>
          </>
        )}
      </DataState>

      {toast && <Toast message={toast} tone="ok" onDone={() => setToast(null)} />}
    </div>
  );
}
