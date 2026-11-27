import type { TodayItem } from '@x10/shared/ui';

import { formatShortDate, isClosingSoon, type ServiceSchedule } from './rules';

export type DialLens = 'cutoff' | 'capacity' | 'risk' | 'surcharge' | 'region';
export type DialRole = 'planner' | 'manager';

export interface CutoffTodayItem extends TodayItem {
  serviceId: string;
  targetLens: DialLens;
}

/**
 * Ranks 3–5 actionable items for TodayPanel:
 * - Drifted banners (> 1h off recomputed order-by)
 * - Promises awaiting manager approval
 * - Days at or above 95% capacity
 * - Services closing within 48 hours
 */
export function buildTodayItems(schedules: readonly ServiceSchedule[], role: DialRole): CutoffTodayItem[] {
  const items: CutoffTodayItem[] = [];
  const used = new Set<string>();

  // 1. Drifted published banners (AC 5!)
  for (const s of schedules.filter((x) => x.isDrifted)) {
    used.add(s.service.id);
    const mins = Math.abs(s.driftMinutes ?? 0);
    items.push({
      id: `drift-${s.service.id}`,
      serviceId: s.service.id,
      title: `${s.service.serviceName} banner drifted`,
      severity: 'bad',
      value: `${mins}m`,
      unit: 'drift',
      lens: 'Last ship day',
      targetLens: 'cutoff',
      meta: `${s.service.code} · published banner differs from evidence`,
    });
  }

  // 2. Pending promises awaiting manager approval
  for (const s of schedules.filter((x) => x.pendingPromise && !used.has(x.service.id))) {
    used.add(s.service.id);
    items.push({
      id: `pending-${s.service.id}`,
      serviceId: s.service.id,
      title: `${s.service.serviceName} awaiting approval`,
      severity: role === 'manager' ? 'bad' : 'warn',
      value: '1',
      unit: 'pending',
      lens: 'Last ship day',
      targetLens: 'cutoff',
      meta: `${s.service.code} · banner extension request`,
    });
  }

  // 3. Capacity >= 95% (full days pushing ship day earlier)
  for (const s of schedules.filter((x) => x.fullDays.length > 0 && !used.has(x.service.id))) {
    used.add(s.service.id);
    items.push({
      id: `cap-${s.service.id}`,
      serviceId: s.service.id,
      title: `${s.service.serviceName} capacity ≥95%`,
      severity: 'warn',
      value: `${Math.round(s.maxUtilization * 100)}%`,
      unit: 'booked',
      lens: 'Capacity',
      targetLens: 'capacity',
      meta: s.capacityShifted
        ? `${s.service.code} · shifted ${formatShortDate(s.p90ShipDay)} → ${formatShortDate(s.effectiveP90ShipDay)}`
        : `${s.service.code} · ${s.fullDays.length} day(s) full`,
    });
  }

  // 4. Services closing within 48 hours
  const closingSoon = [...schedules]
    .filter((x) => isClosingSoon(x) && !used.has(x.service.id))
    .sort((a, b) => a.hoursUntilCutoff - b.hoursUntilCutoff);
  for (const s of closingSoon) {
    if (items.length >= 5) break;
    used.add(s.service.id);
    items.push({
      id: `soon-${s.service.id}`,
      serviceId: s.service.id,
      title: `${s.service.serviceName} closing soon`,
      severity: 'info',
      value: `${Math.max(1, Math.round(s.hoursUntilCutoff))}h`,
      unit: 'left',
      lens: 'Last ship day',
      targetLens: 'cutoff',
      meta: `${s.service.code} · last ship ${formatShortDate(s.effectiveP90ShipDay)}`,
    });
  }

  // 5. Highest transit spread (p90 - p50) if room remains
  if (items.length < 5) {
    const spread = [...schedules]
      .filter((x) => !used.has(x.service.id))
      .sort((a, b) => b.transitSpreadDays - a.transitSpreadDays)[0];
    if (spread) {
      items.push({
        id: `spread-${spread.service.id}`,
        serviceId: spread.service.id,
        title: `${spread.service.serviceName} transit spread`,
        severity: 'info',
        value: `+${spread.transitSpreadDays}d`,
        unit: 'p90−p50',
        lens: 'Transit risk',
        targetLens: 'risk',
        meta: `${spread.service.code} · ${spread.service.transitP50}d–${spread.service.transitP90}d`,
      });
    }
  }

  return items.slice(0, 5);
}
