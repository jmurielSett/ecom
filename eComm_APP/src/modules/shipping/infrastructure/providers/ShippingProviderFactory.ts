import type { IShippingProvider, ShippingCarrier } from '../../domain/IShippingRepository.js';
import { ManualShippingProvider } from './ManualShippingProvider.js';

/**
 * Devuelve el provider adecuado según el carrier.
 * En Fase 1 todos los carriers externos caen en ManualShippingProvider
 * hasta que se implementen sus integraciones reales.
 */
export class ShippingProviderFactory {
  static create(carrier: ShippingCarrier): IShippingProvider {
    switch (carrier) {
      case 'CORREOS':
      case 'MRW':
      case 'SEUR':
      case 'DHL':
      case 'GLS':
      case 'NACEX':
      case 'MANUAL':
      default:
        return new ManualShippingProvider();
    }
  }
}
