import { ForbiddenError } from '../../../shared/errors.js';
import type { IUserStoreRoleRepository } from '../../stores/domain/IStoreRepository.js';
import type {
    ApplicableRate,
    CreateRateInput,
    IShippingProvider,
    IShippingRepository,
    ShipmentRequest,
    ShipmentResponse,
    ShippingCarrier,
    ShippingRateRecord,
    TrackingEvent,
    UpsertShippingConfigInput,
    WeightRule,
} from './IShippingRepository.js';

export class ShippingConfigNotFoundError extends Error {
  constructor(carrier: string) { super(`Configuración de envío no encontrada para ${carrier}`); this.name = 'ShippingConfigNotFoundError'; }
}

const MANAGE_ROLES = ['OWNER', 'STAFF'] as const;

// ─── Rate calculation helper ──────────────────────────────────────────────────

function calculateRate(rate: ShippingRateRecord, cartTotal: number, weightGrams: number): number | null {
  switch (rate.rateType) {
    case 'FLAT':
      return rate.flatAmount ?? null;
    case 'FREE_ABOVE':
      if (rate.freeAboveAmount === null) return null;
      return cartTotal >= rate.freeAboveAmount ? 0 : null;
    case 'BY_WEIGHT': {
      if (!rate.weightRules?.length) return null;
      const sorted = [...rate.weightRules].sort((a: WeightRule, b: WeightRule) => a.upToGrams - b.upToGrams);
      const rule = sorted.find((r: WeightRule) => weightGrams <= r.upToGrams);
      return rule?.price ?? null;
    }
  }
}

// ─── Use Cases ────────────────────────────────────────────────────────────────

export class GetShippingRatesUseCase {
  constructor(private readonly shippingRepo: IShippingRepository) {}

  async execute(
    storeId: string,
    cartTotal: number,
    weightGrams: number,
  ): Promise<ApplicableRate[]> {
    const rates = await this.shippingRepo.listRates(storeId);
    const applicable: ApplicableRate[] = [];

    for (const rate of rates) {
      if (!rate.isActive) continue;
      const amount = calculateRate(rate, cartTotal, weightGrams);
      if (amount !== null) {
        applicable.push({ id: rate.id, name: rate.name, amount, minDays: rate.minDays, maxDays: rate.maxDays });
      }
    }

    return applicable.sort((a, b) => a.amount - b.amount);
  }
}

export class CreateShipmentUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
    private readonly providerFactory: (carrier: ShippingCarrier) => IShippingProvider,
  ) {}

  async execute(
    actorId: string,
    storeId: string,
    carrier: ShippingCarrier,
    request: ShipmentRequest,
  ): Promise<ShipmentResponse> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }

    const config = await this.shippingRepo.getConfig(storeId, carrier);
    if (!config) throw new ShippingConfigNotFoundError(carrier);

    const provider = this.providerFactory(carrier);
    return provider.createShipment(request, config);
  }
}

export class GetTrackingUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly providerFactory: (carrier: ShippingCarrier) => IShippingProvider,
  ) {}

  async execute(
    storeId: string,
    carrier: ShippingCarrier,
    trackingNumber: string,
  ): Promise<TrackingEvent[]> {
    const config = await this.shippingRepo.getConfig(storeId, carrier);
    if (!config) throw new ShippingConfigNotFoundError(carrier);

    const provider = this.providerFactory(carrier);
    return provider.getTracking(trackingNumber, config);
  }
}

export class UpsertShippingConfigUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, input: UpsertShippingConfigInput) {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.shippingRepo.upsertConfig(storeId, input);
  }
}

export class ListShippingConfigsUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string) {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.shippingRepo.listConfigs(storeId);
  }
}

export class CreateShippingRateUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, input: Omit<CreateRateInput, 'storeId'>) {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.shippingRepo.createRate({ ...input, storeId });
  }
}

export class UpdateShippingRateUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, rateId: string, input: Partial<Omit<CreateRateInput, 'storeId'>>) {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.shippingRepo.updateRate(rateId, storeId, input);
  }
}

export class DeleteShippingRateUseCase {
  constructor(
    private readonly shippingRepo: IShippingRepository,
    private readonly roleRepo: IUserStoreRoleRepository,
  ) {}

  async execute(actorId: string, storeId: string, rateId: string): Promise<void> {
    const role = await this.roleRepo.getRole(actorId, storeId);
    if (!role || !MANAGE_ROLES.includes(role as typeof MANAGE_ROLES[number])) {
      throw new ForbiddenError();
    }
    return this.shippingRepo.deleteRate(rateId, storeId);
  }
}
