import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Checkbox,
  DataState,
  Dialog,
  Field,
  InlineError,
  Input,
  PageHeader,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import { loadCutoffData, updateCarrierService } from '../domain/cutoff';
import { formatShortDateTime, type ServiceSchedule } from '../domain/rules';
import type { Schema } from '../model';

export function WindingKeyPage() {
  const { store, me } = useApp<Schema>();
  const [params] = useSearchParams();
  const highlightCode = params.get('code');

  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);

  const schedules = state.data?.schedules ?? [];

  const [editing, setEditing] = useState<ServiceSchedule | null>(null);
  const [p50, setP50] = useState('');
  const [p90, setP90] = useState('');
  const [cutoffHour, setCutoffHour] = useState('');
  const [surcharge, setSurcharge] = useState('');
  const [shipsWeekends, setShipsWeekends] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function openEdit(s: ServiceSchedule) {
    setEditing(s);
    setP50(String(s.service.transitP50));
    setP90(String(s.service.transitP90));
    setCutoffHour(String(s.service.cutoffHour));
    setSurcharge(String(s.service.peakSurcharge));
    setShipsWeekends(s.service.shipsWeekends);
    setError(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      await updateCarrierService(
        store,
        editing.service.id,
        {
          transitP50: Number(p50),
          transitP90: Number(p90),
          cutoffHour: Number(cutoffHour),
          peakSurcharge: Number(surcharge),
          shipsWeekends,
        },
        me,
      );
      setToast(`Updated transit and cutoff parameters for ${editing.service.code}.`);
      setEditing(null);
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save carrier service.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Winding key" subtitle="Adjust carrier p50/p90 transit days, DC cutoff hours, and weekend dispatch rules." />

      <DataState state={state} isEmpty={(d) => d.schedules.length === 0}>
        {() => (
          <TableWrap label="Carrier service parameters">
            <Table stickyHeader>
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Carrier & service</Th>
                  <Th>Region</Th>
                  <Th numeric>p50 (d)</Th>
                  <Th numeric>p90 (d)</Th>
                  <Th numeric>DC cutoff</Th>
                  <Th>Weekends</Th>
                  <Th numeric>Surcharge</Th>
                  <Th>Effective order-by</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => {
                  const canEdit = me.isAdmin || s.service.ownerSub === me.sub;
                  return (
                    <Tr key={s.service.id} selected={highlightCode === s.service.code}>
                      <Td className="font-mono text-xs">{s.service.code}</Td>
                      <Td>
                        <div className="font-medium">{s.service.serviceName}</div>
                        <div className="text-xs text-muted">{s.service.carrier}</div>
                      </Td>
                      <Td>{s.service.region}</Td>
                      <Td numeric>{s.service.transitP50}</Td>
                      <Td numeric>{s.service.transitP90}</Td>
                      <Td numeric>{String(s.service.cutoffHour).padStart(2, '0')}:00</Td>
                      <Td>
                        <Badge tone={s.service.shipsWeekends ? 'ok' : 'neutral'}>
                          {s.service.shipsWeekends ? 'Yes' : 'No'}
                        </Badge>
                      </Td>
                      <Td numeric>${s.service.peakSurcharge.toFixed(2)}</Td>
                      <Td className="font-mono text-xs">{formatShortDateTime(s.effectiveOrderByIso, 0)}</Td>
                      <Td>
                        <Button size="sm" variant="secondary" disabled={!canEdit} onClick={() => openEdit(s)}>
                          Edit
                        </Button>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </DataState>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Wind ${editing.service.code}` : 'Wind'}
        description={editing ? `${editing.service.carrier} · ${editing.service.serviceName}` : undefined}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="p50 transit (days)" htmlFor="wk-p50">
              <Input id="wk-p50" type="number" min={1} max={14} value={p50} onChange={(e) => setP50(e.target.value)} />
            </Field>
            <Field label="p90 transit (days)" htmlFor="wk-p90">
              <Input id="wk-p90" type="number" min={1} max={14} value={p90} onChange={(e) => setP90(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="DC cutoff hour (0–23)" htmlFor="wk-cut" hint="Order-by subtracts 2h pick lead">
              <Input id="wk-cut" type="number" min={2} max={23} value={cutoffHour} onChange={(e) => setCutoffHour(e.target.value)} />
            </Field>
            <Field label="Peak surcharge ($)" htmlFor="wk-sur">
              <Input id="wk-sur" type="number" step="0.25" min={0} value={surcharge} onChange={(e) => setSurcharge(e.target.value)} />
            </Field>
          </div>
          <Checkbox
            label="Carrier dispatches on Saturday and Sunday"
            checked={shipsWeekends}
            onChange={setShipsWeekends}
          />
          {error && <InlineError error={error} />}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={busy}>
              Save parameters
            </Button>
          </div>
        </form>
      </Dialog>

      {toast && <Toast message={toast} tone="ok" onDone={() => setToast(null)} />}
    </div>
  );
}
