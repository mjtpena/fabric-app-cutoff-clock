import {
  CLOSING_SOON_H,
  DRIFT_THRESHOLD_MIN,
  EXTEND_LIMIT_H,
  FULL_AT,
  PICK_LEAD_H,
  WARN_AT,
} from './config';
import type { CapacityDay, CarrierBlackout, CarrierService, DeliveryPromise, PromiseConfidence } from '../model';

export interface ServiceSchedule {
  service: CarrierService;
  deadlineKey: string;
  p50ShipDay: string;
  p90ShipDay: string;
  effectiveP90ShipDay: string;
  capacityShifted: boolean;
  p90OrderByIso: string;
  effectiveOrderByIso: string;
  p50OrderByIso: string;
  closed: boolean;
  hoursUntilCutoff: number;
  transitSpreadDays: number;
  maxUtilization: number;
  fullDays: string[];
  warnDays: string[];
  blackoutDays: string[];
  publishedPromise: DeliveryPromise | null;
  pendingPromise: DeliveryPromise | null;
  driftMinutes: number | null;
  isDrifted: boolean;
}

/** Format a Date or ISO string as UTC YYYY-MM-DD. */
export function toDayKey(d: Date | string): string {
  const dt = typeof d === 'string' ? new Date(d) : d;
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dayKeyToUtcDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

export function addUtcDays(key: string, delta: number): string {
  const dt = dayKeyToUtcDate(key);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return toDayKey(dt);
}

export function isWeekend(key: string): boolean {
  const dow = dayKeyToUtcDate(key).getUTCDay();
  return dow === 0 || dow === 6;
}

export function isValidShipDay(key: string, blackouts: ReadonlySet<string>, shipsWeekends: boolean): boolean {
  if (!shipsWeekends && isWeekend(key)) return false;
  if (blackouts.has(key)) return false;
  return true;
}

/**
 * Rule 1: Last ship day.
 * Counts back `transit` valid shipping days from `deadlineKey`, skipping weekends (unless shipsWeekends) and blackouts.
 */
export function subBusinessDays(
  deadlineKey: string,
  transit: number,
  blackouts: ReadonlySet<string>,
  shipsWeekends: boolean,
): string {
  let cursor = deadlineKey;
  let remaining = Math.max(0, Math.floor(transit));
  let guard = 0;
  while (remaining > 0 && guard < 90) {
    cursor = addUtcDays(cursor, -1);
    guard++;
    if (isValidShipDay(cursor, blackouts, shipsWeekends)) {
      remaining--;
    }
  }
  return cursor;
}

/**
 * Rule 2: Order-by time = lastShipDay at (cutoffHour - PICK_LEAD_H) DC local time (stored as UTC hour).
 */
export function computeOrderByIso(shipDayKey: string, cutoffHour: number, pickLeadH = PICK_LEAD_H): string {
  const dt = dayKeyToUtcDate(shipDayKey);
  const effectiveHour = cutoffHour - pickLeadH;
  dt.setUTCHours(effectiveHour, 0, 0, 0);
  return dt.toISOString();
}

/**
 * Rule 3: Capacity-aware effective last ship day.
 * If booked/capacity >= FULL_AT on nominalShipDay, move back to the latest earlier valid shipping day with free capacity.
 */
export function resolveCapacityShipDay(
  nominalShipDay: string,
  capacityByDay: ReadonlyMap<string, CapacityDay>,
  blackouts: ReadonlySet<string>,
  shipsWeekends: boolean,
): { effectiveShipDay: string; shifted: boolean } {
  const isFull = (key: string) => {
    const cap = capacityByDay.get(key);
    if (!cap || cap.capacity <= 0) return false;
    return cap.booked / cap.capacity >= FULL_AT;
  };

  if (!isFull(nominalShipDay)) {
    return { effectiveShipDay: nominalShipDay, shifted: false };
  }

  let cursor = nominalShipDay;
  for (let i = 0; i < 30; i++) {
    cursor = addUtcDays(cursor, -1);
    if (isValidShipDay(cursor, blackouts, shipsWeekends) && !isFull(cursor)) {
      return { effectiveShipDay: cursor, shifted: true };
    }
  }
  return { effectiveShipDay: nominalShipDay, shifted: true };
}

/**
 * Rule 4: Validate proposed order-by against computed p90 evidence and determine approval requirement.
 */
export function evaluatePromiseProposal(args: {
  proposedOrderByIso: string;
  computedP90OrderByIso: string;
  currentPublished: DeliveryPromise | null;
  note?: string | null;
}): { ok: true; needsApproval: boolean; reason: string } | { ok: false; error: string } {
  const propMs = new Date(args.proposedOrderByIso).getTime();
  const p90Ms = new Date(args.computedP90OrderByIso).getTime();

  if (propMs > p90Ms) {
    return {
      ok: false,
      error: `Cannot promise after the p90 evidence cutoff (${formatShortDateTime(args.computedP90OrderByIso)}).`,
    };
  }

  if (!args.currentPublished) {
    return { ok: true, needsApproval: false, reason: 'Initial evidence-backed promise within p90 cutoff.' };
  }

  const pubMs = new Date(args.currentPublished.orderByAt).getTime();
  const diffHours = (propMs - pubMs) / 3_600_000;

  if (diffHours > 0) {
    if (!args.note?.trim()) {
      return {
        ok: false,
        error: 'Extending a published order-by time later requires a justification note for manager approval.',
      };
    }
    return {
      ok: true,
      needsApproval: true,
      reason: `Extends published cutoff by +${diffHours.toFixed(1)}h — requires manager approval.`,
    };
  }

  if (Math.abs(diffHours) > EXTEND_LIMIT_H) {
    return {
      ok: true,
      needsApproval: true,
      reason: `Tightens published cutoff by ${Math.abs(diffHours).toFixed(1)}h (> ${EXTEND_LIMIT_H}h) — requires manager approval.`,
    };
  }

  return {
    ok: true,
    needsApproval: false,
    reason: `Tightens published cutoff by ${Math.abs(diffHours).toFixed(1)}h (≤ ${EXTEND_LIMIT_H}h) — automatic publish.`,
  };
}

/**
 * Rule 5: Banner drift check (> 60 min difference between published orderByAt and recomputed effective orderByAt).
 */
export function computeBannerDriftMin(publishedOrderByIso: string, recomputedOrderByIso: string): number {
  return Math.round((new Date(publishedOrderByIso).getTime() - new Date(recomputedOrderByIso).getTime()) / 60_000);
}

export function isBannerDrifted(driftMin: number | null): boolean {
  return driftMin !== null && Math.abs(driftMin) > DRIFT_THRESHOLD_MIN;
}

export function buildServiceSchedule(
  service: CarrierService,
  deadlineKey: string,
  capacities: readonly CapacityDay[],
  blackouts: readonly CarrierBlackout[],
  promises: readonly DeliveryPromise[],
  nowMs: number,
): ServiceSchedule {
  const blackoutSet = new Set<string>();
  for (const b of blackouts) {
    if (b.serviceId === null || b.serviceId === service.id) {
      blackoutSet.add(toDayKey(b.day));
    }
  }

  const capMap = new Map<string, CapacityDay>();
  let maxUtilization = 0;
  const fullDays: string[] = [];
  const warnDays: string[] = [];

  for (const c of capacities) {
    if (c.serviceId !== service.id) continue;
    const key = toDayKey(c.day);
    capMap.set(key, c);
    const ratio = c.capacity > 0 ? c.booked / c.capacity : 0;
    if (ratio > maxUtilization) maxUtilization = ratio;
    if (ratio >= FULL_AT) fullDays.push(key);
    else if (ratio >= WARN_AT) warnDays.push(key);
  }

  const p50ShipDay = subBusinessDays(deadlineKey, service.transitP50, blackoutSet, service.shipsWeekends);
  const p90ShipDay = subBusinessDays(deadlineKey, service.transitP90, blackoutSet, service.shipsWeekends);
  const { effectiveShipDay: effectiveP90ShipDay, shifted: capacityShifted } = resolveCapacityShipDay(
    p90ShipDay,
    capMap,
    blackoutSet,
    service.shipsWeekends,
  );

  const p50OrderByIso = computeOrderByIso(p50ShipDay, service.cutoffHour);
  const p90OrderByIso = computeOrderByIso(p90ShipDay, service.cutoffHour);
  const effectiveOrderByIso = computeOrderByIso(effectiveP90ShipDay, service.cutoffHour);

  const hoursUntilCutoff = (new Date(effectiveOrderByIso).getTime() - nowMs) / 3_600_000;
  const closed = hoursUntilCutoff <= 0;

  const svcPromises = promises.filter((p) => p.serviceId === service.id);
  const publishedPromise = svcPromises.find((p) => p.status === 'published') ?? null;
  const pendingPromise = svcPromises.find((p) => p.status === 'pending') ?? null;

  const driftMinutes = publishedPromise ? computeBannerDriftMin(publishedPromise.orderByAt, effectiveOrderByIso) : null;
  const isDrifted = isBannerDrifted(driftMinutes);

  return {
    service,
    deadlineKey,
    p50ShipDay,
    p90ShipDay,
    effectiveP90ShipDay,
    capacityShifted,
    p90OrderByIso,
    effectiveOrderByIso,
    p50OrderByIso,
    closed,
    hoursUntilCutoff,
    transitSpreadDays: Math.max(0, service.transitP90 - service.transitP50),
    maxUtilization,
    fullDays: fullDays.sort(),
    warnDays: warnDays.sort(),
    blackoutDays: Array.from(blackoutSet).sort(),
    publishedPromise,
    pendingPromise,
    driftMinutes,
    isDrifted,
  };
}

export function isClosingSoon(s: ServiceSchedule): boolean {
  return !s.closed && s.hoursUntilCutoff <= CLOSING_SOON_H;
}

export function formatShortDate(keyOrIso: string): string {
  const dt = keyOrIso.length === 10 ? dayKeyToUtcDate(keyOrIso) : new Date(keyOrIso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatShortDateTime(iso: string, offsetHours = 0): string {
  const dt = new Date(new Date(iso).getTime() + offsetHours * 3_600_000);
  const mon = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${mon} ${hh}:${mm}`;
}

export function computeNominalForConfidence(
  service: CarrierService,
  deadlineKey: string,
  confidence: PromiseConfidence,
  blackouts: ReadonlySet<string>,
): { shipDay: string; orderByIso: string } {
  const transit = confidence === 'p90' ? service.transitP90 : service.transitP50;
  const shipDay = subBusinessDays(deadlineKey, transit, blackouts, service.shipsWeekends);
  return { shipDay, orderByIso: computeOrderByIso(shipDay, service.cutoffHour) };
}
