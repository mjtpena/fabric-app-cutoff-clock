import { boolean, decimal, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

export type ServiceRegion = 'metro' | 'regional' | 'remote';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
})
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['ownerSub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
})
export class CarrierService {
  @uuid() id!: string;
  @text({ min: 2, max: 20 }) code!: string;
  @text({ min: 2, max: 40 }) carrier!: string;
  @text({ min: 3, max: 60 }) serviceName!: string;
  @set('metro', 'regional', 'remote') region!: ServiceRegion;
  @int() transitP50!: number;
  @int() transitP90!: number;
  @int() cutoffHour!: number;
  @boolean() shipsWeekends!: boolean;
  @decimal() peakSurcharge!: number;
  @text({ min: 1, max: 255 }) ownerSub!: string;
  @text({ min: 1, max: 100 }) ownerName!: string;
}
