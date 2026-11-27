import { AppMarker } from './AppMarker.js';
import { CapacityDay } from './CapacityDay.js';
import { CarrierBlackout } from './CarrierBlackout.js';
import { CarrierService } from './CarrierService.js';
import { DeliveryPromise } from './DeliveryPromise.js';
import { Person } from './Person.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  CarrierService: CarrierService;
  CapacityDay: CapacityDay;
  CarrierBlackout: CarrierBlackout;
  DeliveryPromise: DeliveryPromise;
};

export const schema = [Person, AppMarker, CarrierService, CapacityDay, CarrierBlackout, DeliveryPromise];
