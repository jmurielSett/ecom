import type {
    IShippingProvider,
    ShipmentRequest,
    ShipmentResponse,
    ShippingCarrier,
    ShippingConfig,
    TrackingEvent,
} from '../../domain/IShippingRepository.js';

/**
 * Provider manual: no llama a ninguna API externa.
 * Se usa para tiendas que gestionan el envío por su cuenta.
 */
export class ManualShippingProvider implements IShippingProvider {
  readonly carrier: ShippingCarrier = 'MANUAL';

  async createShipment(
    _request: ShipmentRequest,
    _config: ShippingConfig,
  ): Promise<ShipmentResponse> {
    return {
      trackingNumber: '',
      trackingUrl:    '',
      labelUrl:       '',
    };
  }

  async getTracking(
    _trackingNumber: string,
    _config: ShippingConfig,
  ): Promise<TrackingEvent[]> {
    return [];
  }
}
