import { date, entity, int, role, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', ['read', 'create', 'update'])
export class CapacityDay {
  @uuid() id!: string;
  @uuid() serviceId!: string;
  @date() day!: Date;
  @int() capacity!: number;
  @int() booked!: number;
}
