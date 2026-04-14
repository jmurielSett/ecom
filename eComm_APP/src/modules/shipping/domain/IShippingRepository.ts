// ─── Carrier + Provider types ─────────────────────────────────────────────────

export type ShippingCarrier = 'MANUAL' | 'CORREOS' | 'MRW' | 'SEUR' | 'DHL' | 'GLS' | 'NACEX';
export type ShippingRateType = 'FLAT' | 'BY_WEIGHT' | 'FREE_ABOVE';

export interface Address {
  firstName: string;
  lastName: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  province: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
}

export interface ShipmentRequest {
  orderNumber: string;
  senderName: string;
  senderAddress: Address;
  recipientName: string;
  recipientAddress: Address;
  recipientPhone: string;
  recipientEmail: string;
  weightGrams: number;
  description: string;
  declaredValueEur: number;
}

export interface ShipmentResponse {
  trackingNumber: string;
  trackingUrl: string;
  labelUrl: string;
  carrierRef?: string;
  estimatedDeliveryDate?: Date;
}

export interface TrackingEvent {
  timestamp: Date;
  status: string;
  location?: string;
  code?: string;
}

// ─── Shipping Config ──────────────────────────────────────────────────────────

/** La config que se pasa a los providers tiene las credenciales ya descifradas */
export interface ShippingConfig {
  carrier: ShippingCarrier;
  apiKey: string | null;
  apiSecret: string | null;
  apiEndpoint: string | null;
  accountNumber: string | null;
}

export interface ShippingConfigRecord {
  id: string;
  storeId: string;
  carrier: ShippingCarrier;
  /** En BD cifrado; al devolver al cliente siempre '••••••••' */
  apiKey: string | null;
  apiSecret: string | null;
  apiEndpoint: string | null;
  accountNumber: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertShippingConfigInput {
  carrier: ShippingCarrier;
  apiKey?: string | null;
  apiSecret?: string | null;
  apiEndpoint?: string | null;
  accountNumber?: string | null;
  isActive?: boolean;
}

// ─── Shipping Rate ────────────────────────────────────────────────────────────

export interface WeightRule {
  upToGrams: number;
  price: number;
}

export interface ShippingRateRecord {
  id: string;
  storeId: string;
  shippingConfigId: string | null;
  name: string;
  rateType: ShippingRateType;
  flatAmount: number | null;
  freeAboveAmount: number | null;
  weightRules: WeightRule[] | null;
  minDays: number | null;
  maxDays: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface CreateRateInput {
  storeId: string;
  shippingConfigId?: string | null;
  name: string;
  rateType: ShippingRateType;
  flatAmount?: number | null;
  freeAboveAmount?: number | null;
  weightRules?: WeightRule[] | null;
  minDays?: number | null;
  maxDays?: number | null;
  sortOrder?: number;
}

export interface ApplicableRate {
  id: string;
  name: string;
  amount: number;
  minDays: number | null;
  maxDays: number | null;
}

// ─── Provider interface ───────────────────────────────────────────────────────

export interface IShippingProvider {
  readonly carrier: ShippingCarrier;
  createShipment(request: ShipmentRequest, config: ShippingConfig): Promise<ShipmentResponse>;
  getTracking(trackingNumber: string, config: ShippingConfig): Promise<TrackingEvent[]>;
  cancelShipment?(trackingNumber: string, config: ShippingConfig): Promise<void>;
}

// ─── Repository ───────────────────────────────────────────────────────────────

export interface IShippingRepository {
  /** Config de un transportista concreto para la tienda (credenciales descifradas) */
  getConfig(storeId: string, carrier: ShippingCarrier): Promise<ShippingConfig | null>;
  /** Config para mostrar en el panel (credenciales enmascaradas) */
  getConfigRecord(storeId: string, carrier: ShippingCarrier): Promise<ShippingConfigRecord | null>;
  listConfigs(storeId: string): Promise<ShippingConfigRecord[]>;
  upsertConfig(storeId: string, input: UpsertShippingConfigInput): Promise<ShippingConfigRecord>;
  listRates(storeId: string): Promise<ShippingRateRecord[]>;
  createRate(input: CreateRateInput): Promise<ShippingRateRecord>;
  updateRate(rateId: string, storeId: string, input: Partial<Omit<CreateRateInput, 'storeId'>>): Promise<ShippingRateRecord>;
  deleteRate(rateId: string, storeId: string): Promise<void>;
}
