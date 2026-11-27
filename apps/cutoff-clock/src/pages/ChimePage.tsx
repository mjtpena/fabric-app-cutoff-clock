import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CheckCircle2 } from 'lucide-react';
import { useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Callout,
  Card,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  TextArea,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import { approvePromise, loadCutoffData, submitPromise } from '../domain/cutoff';
import { formatShortDate, formatShortDateTime } from '../domain/rules';
import type { Schema } from '../model';

export function ChimePage() {
  const { store, me } = useApp<Schema>();
  const [params] = useSearchParams();
  const initialCode = params.get('code') ?? '';

  const loader = useCallback(() => loadCutoffData(store), [store]);
  const state = useAsync(loader, [loader]);

  const schedules = state.data?.schedules ?? [];
  const promises = state.data?.promises ?? [];

  const [serviceId, setServiceId] = useState('');
  const [orderByLocal, setOrderByLocal] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (schedules.length === 0) return;
    if (!serviceId) {
      const match = initialCode ? schedules.find((s) => s.service.code === initialCode) : schedules[0];
      const chosen = match ?? schedules[0];
      setServiceId(chosen.service.id);
      setOrderByLocal(chosen.effectiveOrderByIso.slice(0, 16));
      setBannerText(`Order by ${formatShortDateTime(chosen.effectiveOrderByIso, 0)} DC time for guaranteed ${chosen.service.serviceName}`);
    }
  }, [schedules, initialCode, serviceId]);

  const selected = useMemo(
    () => schedules.find((s) => s.service.id === serviceId) ?? schedules[0] ?? null,
    [schedules, serviceId],
  );

  const pendingPromises = useMemo(() => promises.filter((p) => p.status === 'pending' || p.status === 'draft'), [promises]);
  const svcById = useMemo(() => new Map(schedules.map((s) => [s.service.id, s.service])), [schedules]);

  function onServiceChange(nextId: string) {
    setServiceId(nextId);
    setError(null);
    const s = schedules.find((x) => x.service.id === nextId);
    if (s) {
      setOrderByLocal(s.effectiveOrderByIso.slice(0, 16));
      setBannerText(`Order by ${formatShortDateTime(s.effectiveOrderByIso, 0)} DC time for guaranteed ${s.service.serviceName}`);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const iso = orderByLocal.endsWith('Z') ? orderByLocal : `${orderByLocal}:00.000Z`;
      const res = await submitPromise(
        store,
        {
          serviceId: selected.service.id,
          orderByIso: iso,
          confidence: 'p90',
          bannerText,
          note,
        },
        me,
      );
      setToast(
        res.needsApproval
          ? 'Promise submitted to manager approval queue.'
          : 'Banner promise published immediately.',
      );
      setNote('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit promise.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(id: string) {
    setError(null);
    try {
      await approvePromise(store, id, me);
      setToast('Banner promise approved and published.');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve promise.');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Chime"
        subtitle="Compose storefront banner promises against computed p90 evidence and approve extensions."
      />

      <DataState state={state} isEmpty={(d) => d.schedules.length === 0}>
        {() =>
          selected && (
            <div className="grid gap-6 lg:grid-cols-[440px_1fr]">
              <Card>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Field label="Carrier service" htmlFor="ch-svc" required>
                    <Select id="ch-svc" value={selected.service.id} onChange={(e) => onServiceChange(e.target.value)}>
                      {schedules.map((s) => (
                        <option key={s.service.id} value={s.service.id}>
                          {s.service.code} — {s.service.serviceName}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  <StatStrip columns={2} bare>
                    <Stat
                      label="Computed p90 cutoff"
                      value={formatShortDateTime(selected.effectiveOrderByIso, 0)}
                      hint={
                        selected.capacityShifted
                          ? `Shifted from ${formatShortDate(selected.p90ShipDay)}`
                          : `Ship ${formatShortDate(selected.effectiveP90ShipDay)}`
                      }
                      size="sm"
                    />
                    <Stat
                      label="Published banner"
                      value={
                        selected.publishedPromise
                          ? formatShortDateTime(selected.publishedPromise.orderByAt, 0)
                          : 'None'
                      }
                      tone={selected.isDrifted ? 'bad' : 'ok'}
                      hint={selected.isDrifted ? `Drifted ${Math.abs(selected.driftMinutes ?? 0)}m` : 'In sync'}
                      size="sm"
                    />
                  </StatStrip>

                  <Field
                    label="Proposed order-by (DC UTC)"
                    htmlFor="ch-orderby"
                    hint={`Must not be later than ${formatShortDateTime(selected.effectiveOrderByIso, 0)}`}
                    required
                  >
                    <Input
                      id="ch-orderby"
                      type="datetime-local"
                      value={orderByLocal}
                      onChange={(e) => {
                        setOrderByLocal(e.target.value);
                        setError(null);
                      }}
                    />
                  </Field>

                  <Field label="Storefront banner copy" htmlFor="ch-banner" required counter={{ value: bannerText.length, max: 160 }}>
                    <TextArea id="ch-banner" rows={2} value={bannerText} onChange={(e) => setBannerText(e.target.value)} />
                  </Field>

                  <Field label="Note (required for extensions)" htmlFor="ch-note" counter={{ value: note.length, max: 200 }}>
                    <Input
                      id="ch-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Explain capacity or carrier evidence…"
                    />
                  </Field>

                  {error && <InlineError error={error} />}

                  <Button
                    type="submit"
                    variant="primary"
                    busy={busy}
                    icon={<Bell className="h-4 w-4" />}
                    className="w-full"
                    data-testid="publish-promise-btn"
                  >
                    Publish or request approval
                  </Button>
                </form>
              </Card>

              <Section title="Approval queue & drafts">
                {!me.isAdmin && (
                  <Callout tone="info" title="Manager approval required">
                    Switch to Claire Novak (Merchandising manager) to approve pending extensions.
                  </Callout>
                )}
                <TableWrap label="Pending and draft promises">
                  <Table>
                    <thead>
                      <tr>
                        <Th>Service</Th>
                        <Th>Order-by (DC)</Th>
                        <Th>Status</Th>
                        <Th>Banner</Th>
                        <Th>Action</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingPromises.length === 0 ? (
                        <Tr>
                          <Td colSpan={5} muted>
                            No pending promises awaiting approval.
                          </Td>
                        </Tr>
                      ) : (
                        pendingPromises.map((p) => {
                          const svc = svcById.get(p.serviceId);
                          return (
                            <Tr key={p.id}>
                              <Td className="whitespace-nowrap font-mono text-xs">{svc?.code ?? '—'}</Td>
                              <Td className="font-mono text-xs">{formatShortDateTime(p.orderByAt, 0)}</Td>
                              <Td>
                                <Badge tone={p.status === 'pending' ? 'warn' : 'neutral'}>{p.status}</Badge>
                              </Td>
                              <Td>
                                <div className="text-sm">{p.bannerText}</div>
                                {p.note && <div className="text-xs text-muted">{p.note}</div>}
                              </Td>
                              <Td>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  disabled={!me.isAdmin}
                                  icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => handleApprove(p.id)}
                                >
                                  Approve
                                </Button>
                              </Td>
                            </Tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </TableWrap>
              </Section>
            </div>
          )
        }
      </DataState>

      {toast && <Toast message={toast} tone="ok" onDone={() => setToast(null)} />}
    </div>
  );
}
