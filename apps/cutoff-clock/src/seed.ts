import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import type { Schema, ServiceRegion } from './model';
import { addUtcDays, computeOrderByIso, dayKeyToUtcDate, subBusinessDays, toDayKey } from './domain/rules';

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ServiceSpec {
  code: string;
  carrier: string;
  serviceName: string;
  region: ServiceRegion;
  transitP50: number;
  transitP90: number;
  cutoffHour: number;
  shipsWeekends: boolean;
  peakSurcharge: number;
  ownerIdx: number;
}

const SERVICE_SPECS: ServiceSpec[] = [
  { code: 'NS-EXP-M', carrier: 'NorthStar Parcel', serviceName: 'Metro Overnight Air', region: 'metro', transitP50: 1, transitP90: 2, cutoffHour: 17, shipsWeekends: true, peakSurcharge: 4.5, ownerIdx: 1 },
  { code: 'NS-STD-M', carrier: 'NorthStar Parcel', serviceName: 'Metro Two-Day Ground', region: 'metro', transitP50: 2, transitP90: 3, cutoffHour: 15, shipsWeekends: false, peakSurcharge: 1.75, ownerIdx: 1 },
  { code: 'AR-PRI-R', carrier: 'Aurora Freight', serviceName: 'Regional Priority', region: 'regional', transitP50: 2, transitP90: 4, cutoffHour: 16, shipsWeekends: false, peakSurcharge: 3.25, ownerIdx: 1 },
  { code: 'AR-GND-R', carrier: 'Aurora Freight', serviceName: 'Regional Economy', region: 'regional', transitP50: 4, transitP90: 6, cutoffHour: 14, shipsWeekends: false, peakSurcharge: 1.2, ownerIdx: 0 },
  { code: 'SL-AIR-R', carrier: 'Solstice Courier', serviceName: 'Regional Express', region: 'regional', transitP50: 2, transitP90: 3, cutoffHour: 16, shipsWeekends: true, peakSurcharge: 5.0, ownerIdx: 1 },
  { code: 'SL-REM-A', carrier: 'Solstice Courier', serviceName: 'Remote Air Link', region: 'remote', transitP50: 3, transitP90: 5, cutoffHour: 13, shipsWeekends: false, peakSurcharge: 7.5, ownerIdx: 0 },
  { code: 'NS-REM-G', carrier: 'NorthStar Parcel', serviceName: 'Remote Road Freight', region: 'remote', transitP50: 5, transitP90: 8, cutoffHour: 12, shipsWeekends: false, peakSurcharge: 4.0, ownerIdx: 1 },
  { code: 'AR-WKD-M', carrier: 'Aurora Freight', serviceName: 'Metro Weekend Sameday', region: 'metro', transitP50: 1, transitP90: 2, cutoffHour: 14, shipsWeekends: true, peakSurcharge: 6.25, ownerIdx: 0 },
];

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const rng = createRng(20261206);
  const nowDate = new Date(ctx.now);
  const todayKey = toDayKey(nowDate);
  // Delivery deadline is 12 days from today
  const deadlineKey = addUtcDays(todayKey, 12);

  const admin = ctx.people[0];
  const planner = ctx.people[1] ?? admin;
  const owners = [admin, planner];

  const svcRepo = store.repo('CarrierService');
  const capRepo = store.repo('CapacityDay');
  const boRepo = store.repo('CarrierBlackout');
  const promRepo = store.repo('DeliveryPromise');

  const createdServices = [];
  for (const spec of SERVICE_SPECS) {
    const owner = owners[spec.ownerIdx] ?? admin;
    const row = await svcRepo.create({
      code: spec.code,
      carrier: spec.carrier,
      serviceName: spec.serviceName,
      region: spec.region,
      transitP50: spec.transitP50,
      transitP90: spec.transitP90,
      cutoffHour: spec.cutoffHour,
      shipsWeekends: spec.shipsWeekends,
      peakSurcharge: spec.peakSurcharge,
      ownerSub: owner.sub,
      ownerName: owner.displayName,
    });
    createdServices.push(row);
  }

  // 4 blackout days (3 network-wide, 1 carrier/service-specific)
  const globalBlackout1 = addUtcDays(deadlineKey, -2);
  const globalBlackout2 = addUtcDays(todayKey, 4);
  const globalBlackout3 = addUtcDays(deadlineKey, -1);
  const svcSpecificBlackout = addUtcDays(todayKey, 6);

  await boRepo.create({
    serviceId: null,
    day: dayKeyToUtcDate(globalBlackout1).toISOString(),
    reason: 'Peak hub sortation freeze',
    ownerSub: planner.sub,
  });
  await boRepo.create({
    serviceId: null,
    day: dayKeyToUtcDate(globalBlackout2).toISOString(),
    reason: 'Winter storm tarmac hold',
    ownerSub: planner.sub,
  });
  await boRepo.create({
    serviceId: null,
    day: dayKeyToUtcDate(globalBlackout3).toISOString(),
    reason: 'Christmas Eve linehaul close',
    ownerSub: admin.sub,
  });
  await boRepo.create({
    serviceId: createdServices[2].id,
    day: dayKeyToUtcDate(svcSpecificBlackout).toISOString(),
    reason: 'Aurora regional depot maintenance',
    ownerSub: planner.sub,
  });

  const globalBoSet = new Set([globalBlackout1, globalBlackout2, globalBlackout3]);

  // Compute nominal p90 last ship day for service #1 (Metro Two-Day Ground) and #2 (Regional Priority)
  // so we can place 96%+ capacity right on service #1's last ship day (demonstrating AC 3!)
  const svc1P90 = subBusinessDays(deadlineKey, createdServices[1].transitP90, globalBoSet, createdServices[1].shipsWeekends);
  const svc3BoSet = new Set([...globalBoSet, svcSpecificBlackout]);
  const svc2P90 = subBusinessDays(deadlineKey, createdServices[2].transitP90, svc3BoSet, createdServices[2].shipsWeekends);

  // 21 days of capacity per service (starting 3 days ago through 17 days ahead)
  for (let sIdx = 0; sIdx < createdServices.length; sIdx++) {
    const svc = createdServices[sIdx];
    for (let d = -3; d < 18; d++) {
      const dayKey = addUtcDays(todayKey, d);
      const baseCap = svc.region === 'metro' ? 1200 : svc.region === 'regional' ? 800 : 400;
      let util = 0.42 + rng() * 0.38;

      // Two days at 96%+ capacity (specifically on svc1P90 and svc2P90 to show capacity-shifted last ship day!)
      if (sIdx === 1 && dayKey === svc1P90) {
        util = 0.965;
      } else if (sIdx === 2 && dayKey === svc2P90) {
        util = 0.975;
      } else if (d >= 5 && d <= 8 && sIdx % 2 === 0) {
        util = 0.87 + rng() * 0.05; // amber warn band
      }

      await capRepo.create({
        serviceId: svc.id,
        day: dayKeyToUtcDate(dayKey).toISOString(),
        capacity: baseCap,
        booked: Math.round(baseCap * util),
      });
    }
  }

  // 5 promises:
  // 1. Published and drifted by 90 minutes (AC 5!) on service #0 (Metro Overnight Air)
  const svc0P90 = subBusinessDays(deadlineKey, createdServices[0].transitP90, globalBoSet, createdServices[0].shipsWeekends);
  const svc0ComputedIso = computeOrderByIso(svc0P90, createdServices[0].cutoffHour);
  const svc0DriftedIso = new Date(new Date(svc0ComputedIso).getTime() + 90 * 60_000).toISOString();
  await promRepo.create({
    serviceId: createdServices[0].id,
    deadline: dayKeyToUtcDate(deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(svc0P90).toISOString(),
    orderByAt: svc0DriftedIso,
    confidence: 'p90',
    status: 'published',
    bannerText: 'Order by 16:30 DC time for guaranteed holiday Metro Overnight delivery',
    note: 'Published before carrier tightened airport tender window by 90 min',
    createdBySub: planner.sub,
    createdByName: planner.displayName,
    approvedBySub: admin.sub,
    publishedAt: addUtcDays(todayKey, -3) + 'T10:00:00.000Z',
  });

  // 2. Pending extension on service #2 (Regional Priority)
  const svc2ComputedIso = computeOrderByIso(addUtcDays(svc2P90, -1), createdServices[2].cutoffHour);
  await promRepo.create({
    serviceId: createdServices[2].id,
    deadline: dayKeyToUtcDate(deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(addUtcDays(svc2P90, -1)).toISOString(),
    orderByAt: svc2ComputedIso,
    confidence: 'p90',
    status: 'pending',
    bannerText: 'Regional Priority holiday cutoff — extra evening sort shift requested',
    note: 'Awaiting manager sign-off to extend regional banner by 4 hours',
    createdBySub: planner.sub,
    createdByName: planner.displayName,
    approvedBySub: null,
    publishedAt: null,
  });

  // 3. Draft on service #4 (Regional Express)
  const svc4P90 = subBusinessDays(deadlineKey, createdServices[4].transitP90, globalBoSet, createdServices[4].shipsWeekends);
  const svc4ComputedIso = computeOrderByIso(svc4P90, createdServices[4].cutoffHour);
  await promRepo.create({
    serviceId: createdServices[4].id,
    deadline: dayKeyToUtcDate(deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(svc4P90).toISOString(),
    orderByAt: svc4ComputedIso,
    confidence: 'p90',
    status: 'draft',
    bannerText: 'Solstice Regional Express — order before 14:00 DC time for holiday arrival',
    note: 'Draft prepared for Friday campaign refresh',
    createdBySub: planner.sub,
    createdByName: planner.displayName,
    approvedBySub: null,
    publishedAt: null,
  });

  // 4. Clean published promise on service #5 (Remote Air Link)
  const svc5P90 = subBusinessDays(deadlineKey, createdServices[5].transitP90, globalBoSet, createdServices[5].shipsWeekends);
  const svc5ComputedIso = computeOrderByIso(svc5P90, createdServices[5].cutoffHour);
  await promRepo.create({
    serviceId: createdServices[5].id,
    deadline: dayKeyToUtcDate(deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(svc5P90).toISOString(),
    orderByAt: svc5ComputedIso,
    confidence: 'p90',
    status: 'published',
    bannerText: 'Remote Air Link holiday cutoff — guaranteed arrival before deadline',
    note: 'Verified against airline lift allocation',
    createdBySub: planner.sub,
    createdByName: planner.displayName,
    approvedBySub: admin.sub,
    publishedAt: addUtcDays(todayKey, -2) + 'T09:00:00.000Z',
  });

  // 5. Superseded historical promise on service #5
  await promRepo.create({
    serviceId: createdServices[5].id,
    deadline: dayKeyToUtcDate(deadlineKey).toISOString(),
    lastShipDay: dayKeyToUtcDate(addUtcDays(svc5P90, 1)).toISOString(),
    orderByAt: computeOrderByIso(addUtcDays(svc5P90, 1), createdServices[5].cutoffHour),
    confidence: 'p50',
    status: 'superseded',
    bannerText: 'Early-season Remote Air Link estimate (superseded by p90 cutoff)',
    note: 'Replaced once peak blackout dates were announced',
    createdBySub: planner.sub,
    createdByName: planner.displayName,
    approvedBySub: admin.sub,
    publishedAt: addUtcDays(todayKey, -6) + 'T08:00:00.000Z',
  });
}
