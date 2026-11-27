import type { DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import { limits, type CapacityDay, type CarrierBlackout, type CarrierService, type DeliveryPromise, type PromiseConfidence, type Schema } from '../model';
import { PermissionError, RuleError } from './errors';
import {
  addUtcDays,
  buildServiceSchedule,
  dayKeyToUtcDate,
  evaluatePromiseProposal,
  toDayKey,
  type ServiceSchedule,
} from './rules';

export interface CutoffData {
  services: CarrierService[];
  capacities: CapacityDay[];
  blackouts: CarrierBlackout[];
  promises: DeliveryPromise[];
  schedules: ServiceSchedule[];
  deadlineKey: string;
  todayKey: string;
  nowMs: number;
}

/** Fixed festive delivery deadline relative to seed / current date (14 days ahead of today). */
export function resolveDeadlineKey(promises: readonly DeliveryPromise[], nowMs: number): string {
  if (promises.length > 0) {
    return toDayKey(promises[0].deadline);
  }
  return addUtcDays(toDayKey(new Date(nowMs)), 14);
}

export async function loadCutoffData(store: DataStore<Schema>, nowMs = Date.now()): Promise<CutoffData> {
  const [services, capacities, blackouts, promises] = await Promise.all([
    store.repo('CarrierService').list(),
    store.repo('CapacityDay').list(),
    store.repo('CarrierBlackout').list(),
    store.repo('DeliveryPromise').list(),
  ]);

  services.sort((a, b) => a.transitP90 - b.transitP90 || a.code.localeCompare(b.code));
  blackouts.sort((a, b) => a.day.localeCompare(b.day));
  promises.sort((a, b) => new Date(b.orderByAt).getTime() - new Date(a.orderByAt).getTime());

  const todayKey = toDayKey(new Date(nowMs));
  const deadlineKey = resolveDeadlineKey(promises, nowMs);
  const schedules = services.map((svc) => buildServiceSchedule(svc, deadlineKey, capacities, blackouts, promises, nowMs));

  return { services, capacities, blackouts, promises, schedules, deadlineKey, todayKey, nowMs };
}

export async function updateCarrierService(
  store: DataStore<Schema>,
  serviceId: string,
  patch: Partial<Pick<CarrierService, 'transitP50' | 'transitP90' | 'cutoffHour' | 'shipsWeekends' | 'peakSurcharge'>>,
  actor: Person,
): Promise<CarrierService> {
  const svc = await store.repo('CarrierService').get(serviceId);
  if (!svc) throw new RuleError('Carrier service not found.');
  if (!actor.isAdmin && svc.ownerSub !== actor.sub) {
    throw new PermissionError('Only the service owner or merchandising manager can edit transit and cutoffs.');
  }
  const p50 = patch.transitP50 ?? svc.transitP50;
  const p90 = patch.transitP90 ?? svc.transitP90;
  const cutoff = patch.cutoffHour ?? svc.cutoffHour;
  if (p50 < 1 || p90 < p50) throw new RuleError('p90 transit days must be greater than or equal to p50 (min 1).');
  if (cutoff < 2 || cutoff > 23) throw new RuleError('Cutoff hour must be between 02:00 and 23:00 DC time.');

  return store.repo('CarrierService').update(serviceId, {
    transitP50: Math.round(p50),
    transitP90: Math.round(p90),
    cutoffHour: Math.round(cutoff),
    shipsWeekends: patch.shipsWeekends ?? svc.shipsWeekends,
    peakSurcharge: patch.peakSurcharge ?? svc.peakSurcharge,
  });
}

export async function upsertCapacityDay(
  store: DataStore<Schema>,
  input: { serviceId: string; dayKey: string; capacity: number; booked: number },
): Promise<CapacityDay> {
  if (input.capacity < 1 || input.booked < 0) {
    throw new RuleError('Capacity must be positive and booked must be zero or more.');
  }
  const existing = (await store.repo('CapacityDay').list()).find(
    (c) => c.serviceId === input.serviceId && toDayKey(c.day) === input.dayKey,
  );
  if (existing) {
    return store.repo('CapacityDay').update(existing.id, {
      capacity: Math.round(input.capacity),
      booked: Math.round(input.booked),
    });
  }
  return store.repo('CapacityDay').create({
    serviceId: input.serviceId,
    day: dayKeyToUtcDate(input.dayKey).toISOString(),
    capacity: Math.round(input.capacity),
    booked: Math.round(input.booked),
  });
}

export async function addBlackout(
  store: DataStore<Schema>,
  input: { serviceId: string | null; dayKey: string; reason: string },
  actor: Person,
): Promise<CarrierBlackout> {
  const reason = input.reason.trim();
  if (reason.length < limits.reason.min || reason.length > limits.reason.max) {
    throw new RuleError(`Blackout reason must be ${limits.reason.min}–${limits.reason.max} characters.`);
  }
  return store.repo('CarrierBlackout').create({
    serviceId: input.serviceId,
    day: dayKeyToUtcDate(input.dayKey).toISOString(),
    reason,
    ownerSub: actor.sub,
  });
}

export async function deleteBlackout(store: DataStore<Schema>, id: string, actor: Person): Promise<void> {
  const b = await store.repo('CarrierBlackout').get(id);
  if (!b) throw new RuleError('Blackout not found.');
  if (!actor.isAdmin && b.ownerSub !== actor.sub) {
    throw new PermissionError('Only the blackout owner or manager can remove it.');
  }
  await store.repo('CarrierBlackout').remove(id);
}

export async function submitPromise(
  store: DataStore<Schema>,
  input: {
    serviceId: string;
    orderByIso: string;
    confidence: PromiseConfidence;
    bannerText: string;
    note?: string;
    asDraft?: boolean;
  },
  actor: Person,
  nowMs = Date.now(),
): Promise<{ promise: DeliveryPromise; needsApproval: boolean; reason: string }> {
  const bannerText = input.bannerText.trim();
  if (bannerText.length < limits.bannerText.min || bannerText.length > limits.bannerText.max) {
    throw new RuleError(`Banner text must be ${limits.bannerText.min}–${limits.bannerText.max} characters.`);
  }

  const data = await loadCutoffData(store, nowMs);
  const sched = data.schedules.find((s) => s.service.id === input.serviceId);
  if (!sched) throw new RuleError('Carrier service not found.');

  const evalRes = evaluatePromiseProposal({
    proposedOrderByIso: input.orderByIso,
    computedP90OrderByIso: sched.effectiveOrderByIso,
    currentPublished: sched.publishedPromise,
    note: input.note,
  });

  if (!evalRes.ok) {
    throw new RuleError(evalRes.error);
  }

  const status = input.asDraft ? 'draft' : evalRes.needsApproval ? 'pending' : 'published';

  // If automatically published, supersede previous published promise
  if (status === 'published' && sched.publishedPromise) {
    await store.repo('DeliveryPromise').update(sched.publishedPromise.id, { status: 'superseded' });
  }

  const created = await store.repo('DeliveryPromise').create({
    serviceId: sched.service.id,
    deadline: dayKeyToUtcDate(data.deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(toDayKey(input.orderByIso)).toISOString(),
    orderByAt: new Date(input.orderByIso).toISOString(),
    confidence: input.confidence,
    status,
    bannerText,
    note: input.note?.trim() || null,
    createdBySub: actor.sub,
    createdByName: actor.displayName,
    approvedBySub: status === 'published' ? actor.sub : null,
    publishedAt: status === 'published' ? new Date(nowMs).toISOString() : null,
  });

  return { promise: created, needsApproval: evalRes.needsApproval, reason: evalRes.reason };
}

export async function approvePromise(
  store: DataStore<Schema>,
  promiseId: string,
  actor: Person,
  nowMs = Date.now(),
): Promise<DeliveryPromise> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only a Merchandising manager (admin) can approve banner promises.');
  }
  const target = await store.repo('DeliveryPromise').get(promiseId);
  if (!target) throw new RuleError('Promise not found.');
  if (target.status !== 'pending' && target.status !== 'draft') {
    throw new RuleError('Only pending or draft promises can be approved.');
  }

  const all = await store.repo('DeliveryPromise').list();
  for (const p of all) {
    if (p.serviceId === target.serviceId && p.status === 'published' && p.id !== target.id) {
      await store.repo('DeliveryPromise').update(p.id, { status: 'superseded' });
    }
  }

  return store.repo('DeliveryPromise').update(target.id, {
    status: 'published',
    approvedBySub: actor.sub,
    publishedAt: new Date(nowMs).toISOString(),
  });
}
