import { date, entity, role, text, uuid } from '@microsoft/rayfin-core';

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
export class CarrierBlackout {
  @uuid() id!: string;
  @uuid({ optional: true }) serviceId?: string;
  @date() day!: Date;
  @text({ min: 3, max: 100 }) reason!: string;
  @text({ min: 1, max: 255 }) ownerSub!: string;
}
