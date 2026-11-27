import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

export type PromiseConfidence = 'p50' | 'p90';
export type PromiseStatus = 'draft' | 'pending' | 'published' | 'superseded';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.createdBySub),
})
@role('authenticated', 'update', {
  exclude: ['createdBySub'],
})
export class DeliveryPromise {
  @uuid() id!: string;
  @uuid() serviceId!: string;
  @date() deadline!: Date;
  @date() lastShipDay!: Date;
  @date() orderByAt!: Date;
  @set('p50', 'p90') confidence!: PromiseConfidence;
  @set('draft', 'pending', 'published', 'superseded') status!: PromiseStatus;
  @text({ min: 3, max: 160 }) bannerText!: string;
  @text({ max: 200, optional: true }) note?: string;
  @text({ min: 1, max: 255 }) createdBySub!: string;
  @text({ min: 1, max: 100 }) createdByName!: string;
  @text({ max: 100, optional: true }) approvedBySub?: string;
  @date({ optional: true }) publishedAt?: Date;
}
