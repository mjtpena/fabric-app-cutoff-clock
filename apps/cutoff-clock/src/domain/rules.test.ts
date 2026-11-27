import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '@x10/shared/data';

import { defs, type CapacityDay, type CarrierService, type DeliveryPromise, type Schema } from '../model';
import {
  buildServiceSchedule,
  computeBannerDriftMin,
  computeOrderByIso,
  evaluatePromiseProposal,
  isBannerDrifted,
  resolveCapacityShipDay,
  subBusinessDays,
} from './rules';
import { buildTodayItems } from './today';
import { seed } from '../seed';

const NOW = new Date('2026-12-10T10:00:00.000Z').getTime();

const sampleService: CarrierService = {
  id: 'svc-1',
  code: 'NS-STD-M',
  carrier: 'NorthStar Parcel',
  serviceName: 'Metro Two-Day Ground',
  region: 'metro',
  transitP50: 2,
  transitP90: 3,
  cutoffHour: 15,
  shipsWeekends: false,
  peakSurcharge: 1.75,
  ownerSub: 'demo-planner',
  ownerName: 'Liam Okafor',
};

describe('Cutoff Clock pure domain rules', () => {
  it('AC 1: Wednesday deadline with 3 business days transit and no blackouts lands on previous Friday', () => {
    // 2026-12-23 is a Wednesday; Tue (1), Mon (2), Sun/Sat skipped, Fri 2026-12-18 (3)
    const lastShip = subBusinessDays('2026-12-23', 3, new Set(), false);
    expect(lastShip).toBe('2026-12-18');
  });

  it('AC 2: A blackout on that Friday moves the last ship day to previous Thursday', () => {
    const lastShip = subBusinessDays('2026-12-23', 3, new Set(['2026-12-18']), false);
    expect(lastShip).toBe('2026-12-17');
  });

  it('Rule 1: services that ship weekends do not skip Saturday or Sunday', () => {
    // Wed 2026-12-23 - 3 days = Sun 2026-12-20
    const lastShip = subBusinessDays('2026-12-23', 3, new Set(), true);
    expect(lastShip).toBe('2026-12-20');
  });

  it('Rule 2: order-by subtracts PICK_LEAD_H (2h) from cutoffHour', () => {
    const iso = computeOrderByIso('2026-12-18', 15);
    expect(iso).toBe('2026-12-18T13:00:00.000Z');
  });

  it('AC 3: last ship day at 96% booked reports effective earlier day and marks capacityShifted', () => {
    const capMap = new Map<string, CapacityDay>([
      ['2026-12-18', { id: 'c1', serviceId: 'svc-1', day: '2026-12-18T00:00:00.000Z', capacity: 1000, booked: 960 }],
      ['2026-12-17', { id: 'c2', serviceId: 'svc-1', day: '2026-12-17T00:00:00.000Z', capacity: 1000, booked: 700 }],
    ]);
    const res = resolveCapacityShipDay('2026-12-18', capMap, new Set(), false);
    expect(res.shifted).toBe(true);
    expect(res.effectiveShipDay).toBe('2026-12-17');
  });

  it('AC 4: refuses promise dated after the p90 date with the p90 date shown', () => {
    const res = evaluatePromiseProposal({
      proposedOrderByIso: '2026-12-19T13:00:00.000Z',
      computedP90OrderByIso: '2026-12-18T13:00:00.000Z',
      currentPublished: null,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('Dec 18');
    }
  });

  it('AC 5: published banner differing by 90 minutes from recomputed order-by is flagged drifted in Today', () => {
    const computed = '2026-12-18T13:00:00.000Z';
    const published: DeliveryPromise = {
      id: 'p1',
      serviceId: 'svc-1',
      deadline: '2026-12-23T00:00:00.000Z',
      lastShipDay: '2026-12-18T00:00:00.000Z',
      orderByAt: '2026-12-18T14:30:00.000Z', // +90 min drift
      confidence: 'p90',
      status: 'published',
      bannerText: 'Order by 14:30',
      note: null,
      createdBySub: 'demo-planner',
      createdByName: 'Liam Okafor',
      approvedBySub: 'demo-manager',
      publishedAt: '2026-12-09T10:00:00.000Z',
    };
    const drift = computeBannerDriftMin(published.orderByAt, computed);
    expect(drift).toBe(90);
    expect(isBannerDrifted(drift)).toBe(true);

    const sched = buildServiceSchedule(sampleService, '2026-12-23', [], [], [published], NOW);
    expect(sched.isDrifted).toBe(true);
    const today = buildTodayItems([sched], 'manager');
    expect(today[0].title).toContain('drifted');
  });

  it('seeds 8 services, 21 days capacity per service, 4 blackouts, and 5 promises', async () => {
    const store = createMemoryStore<Schema>(defs);
    const admin = { id: 'p1', sub: 'demo-manager', displayName: 'Claire Novak', email: 'claire@example.com', isAdmin: true, createdAt: new Date(NOW).toISOString() };
    const planner = { id: 'p2', sub: 'demo-planner', displayName: 'Liam Okafor', email: 'liam@example.com', isAdmin: false, createdAt: new Date(NOW).toISOString() };
    await seed(store, { now: new Date(NOW), people: [admin, planner], personas: [] });

    expect((await store.repo('CarrierService').list()).length).toBe(8);
    expect((await store.repo('CapacityDay').list()).length).toBe(8 * 21);
    expect((await store.repo('CarrierBlackout').list()).length).toBe(4);
    expect((await store.repo('DeliveryPromise').list()).length).toBe(5);
  });
});
