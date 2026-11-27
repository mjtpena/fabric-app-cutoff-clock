import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type ServiceRegion = 'metro' | 'regional' | 'remote';
export type PromiseConfidence = 'p50' | 'p90';
export type PromiseStatus = 'draft' | 'pending' | 'published' | 'superseded';

export const limits = {
  code: { min: 2, max: 20 },
  carrier: { min: 2, max: 40 },
  serviceName: { min: 3, max: 60 },
  reason: { min: 3, max: 100 },
  bannerText: { min: 3, max: 160 },
  note: { max: 200 },
} as const;

export interface CarrierService {
  id: string;
  code: string;
  carrier: string;
  serviceName: string;
  region: ServiceRegion;
  transitP50: number;
  transitP90: number;
  cutoffHour: number;
  shipsWeekends: boolean;
  peakSurcharge: number;
  ownerSub: string;
  ownerName: string;
}

export interface CapacityDay {
  id: string;
  serviceId: string;
  day: string;
  capacity: number;
  booked: number;
}

export interface CarrierBlackout {
  id: string;
  serviceId: string | null;
  day: string;
  reason: string;
  ownerSub: string;
}

export interface DeliveryPromise {
  id: string;
  serviceId: string;
  deadline: string;
  lastShipDay: string;
  orderByAt: string;
  confidence: PromiseConfidence;
  status: PromiseStatus;
  bannerText: string;
  note: string | null;
  createdBySub: string;
  createdByName: string;
  approvedBySub: string | null;
  publishedAt: string | null;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  CarrierService: CarrierService;
  CapacityDay: CapacityDay;
  CarrierBlackout: CarrierBlackout;
  DeliveryPromise: DeliveryPromise;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  CarrierService: {
    name: 'CarrierService',
    fields: {
      id: 'uuid',
      code: 'text',
      carrier: 'text',
      serviceName: 'text',
      region: 'text',
      transitP50: 'int',
      transitP90: 'int',
      cutoffHour: 'int',
      shipsWeekends: 'bool',
      peakSurcharge: 'decimal',
      ownerSub: 'text',
      ownerName: 'text',
    },
  },
  CapacityDay: {
    name: 'CapacityDay',
    fields: {
      id: 'uuid',
      serviceId: 'uuid',
      day: 'date',
      capacity: 'int',
      booked: 'int',
    },
  },
  CarrierBlackout: {
    name: 'CarrierBlackout',
    fields: {
      id: 'uuid',
      serviceId: 'uuid',
      day: 'date',
      reason: 'text',
      ownerSub: 'text',
    },
  },
  DeliveryPromise: {
    name: 'DeliveryPromise',
    fields: {
      id: 'uuid',
      serviceId: 'uuid',
      deadline: 'date',
      lastShipDay: 'date',
      orderByAt: 'date',
      confidence: 'text',
      status: 'text',
      bannerText: 'text',
      note: 'text',
      createdBySub: 'text',
      createdByName: 'text',
      approvedBySub: 'text',
      publishedAt: 'date',
    },
  },
};
