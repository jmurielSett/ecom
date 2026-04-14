import { describe, expect, it, vi } from 'vitest';
import type {
    IShippingProvider,
    IShippingRepository,
    ShipmentRequest,
    ShipmentResponse,
    ShippingCarrier,
    ShippingConfig,
    ShippingConfigRecord,
    ShippingRateRecord,
    TrackingEvent
} from '../../../../src/modules/shipping/domain/IShippingRepository';
import {
    CreateShipmentUseCase,
    CreateShippingRateUseCase,
    DeleteShippingRateUseCase,
    GetShippingRatesUseCase,
    GetTrackingUseCase,
    ShippingConfigNotFoundError,
    UpsertShippingConfigUseCase
} from '../../../../src/modules/shipping/domain/ShippingUseCases';
import type { IUserStoreRoleRepository } from '../../../../src/modules/stores/domain/IStoreRepository';
import { ForbiddenError } from '../../../../src/shared/errors';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const STORE_ID = 'store-id';
const RATE_ID  = 'rate-id';

const flatRate: ShippingRateRecord = {
  id: RATE_ID, storeId: STORE_ID, shippingConfigId: null,
  name: 'Envío estándar', rateType: 'FLAT', flatAmount: 4.99,
  freeAboveAmount: null, weightRules: null,
  minDays: 3, maxDays: 5, isActive: true, sortOrder: 0,
};

const freeAboveRate: ShippingRateRecord = {
  id: 'rate-2', storeId: STORE_ID, shippingConfigId: null,
  name: 'Envío gratis +50€', rateType: 'FREE_ABOVE', flatAmount: null,
  freeAboveAmount: 50, weightRules: null,
  minDays: 3, maxDays: 5, isActive: true, sortOrder: 1,
};

const weightRate: ShippingRateRecord = {
  id: 'rate-3', storeId: STORE_ID, shippingConfigId: null,
  name: 'Por peso', rateType: 'BY_WEIGHT', flatAmount: null,
  freeAboveAmount: null,
  weightRules: [{ upToGrams: 1000, price: 3.99 }, { upToGrams: 5000, price: 6.99 }],
  minDays: 2, maxDays: 4, isActive: true, sortOrder: 2,
};

const manualConfig: ShippingConfig = {
  carrier: 'MANUAL', apiKey: null, apiSecret: null, apiEndpoint: null, accountNumber: null,
};

const configRecord: ShippingConfigRecord = {
  id: 'cfg-id', storeId: STORE_ID, carrier: 'MANUAL',
  apiKey: null, apiSecret: null, apiEndpoint: null, accountNumber: null,
  isActive: true, createdAt: new Date(), updatedAt: new Date(),
};

const shipmentResponse: ShipmentResponse = {
  trackingNumber: 'TRK123', trackingUrl: 'https://track.example.com/TRK123', labelUrl: '',
};

const trackingEvents: TrackingEvent[] = [
  { timestamp: new Date(), status: 'En tránsito', location: 'Madrid' },
];

const shipRequest: ShipmentRequest = {
  orderNumber: 'ORD-00001', senderName: 'Tienda', declaredValueEur: 50, weightGrams: 800,
  description: 'Pedido eComm', recipientPhone: '600000000', recipientEmail: 'c@c.com',
  senderAddress: { firstName: 'X', lastName: 'Y', addressLine1: 'C/ A', addressLine2: null, city: 'Madrid', province: null, postalCode: '28001', country: 'ES', phone: null },
  recipientAddress: { firstName: 'X', lastName: 'Y', addressLine1: 'C/ B', addressLine2: null, city: 'BCN', province: null, postalCode: '08001', country: 'ES', phone: null },
};

// ─── Mocks ────────────────────────────────────────────────────────────────────

function makeRepo(opts: {
  rates?: ShippingRateRecord[];
  config?: ShippingConfig | null;
  configRecord?: ShippingConfigRecord | null;
} = {}): IShippingRepository {
  return {
    getConfig:       vi.fn(async (): Promise<ShippingConfig | null> => 'config' in opts ? opts.config ?? null : manualConfig),
    getConfigRecord: vi.fn(async (): Promise<ShippingConfigRecord | null> => 'configRecord' in opts ? opts.configRecord ?? null : configRecord),
    listConfigs:     vi.fn(async () => [configRecord]),
    upsertConfig:    vi.fn(async () => configRecord),
    listRates:       vi.fn(async () => opts.rates ?? [flatRate]),
    createRate:      vi.fn(async () => flatRate),
    updateRate:      vi.fn(async () => flatRate),
    deleteRate:      vi.fn(async () => undefined),
  };
}

function makeRoleRepo(role: 'OWNER' | 'STAFF' | 'CUSTOMER' | null): IUserStoreRoleRepository {
  return {
    getRole:    vi.fn(async () => role),
    assignRole: vi.fn(async () => undefined),
  };
}

function makeProvider(carrier: ShippingCarrier = 'MANUAL'): IShippingProvider {
  return {
    carrier,
    createShipment: vi.fn(async () => shipmentResponse),
    getTracking:    vi.fn(async () => trackingEvents),
  };
}

// ─── GetShippingRatesUseCase ──────────────────────────────────────────────────

describe('GetShippingRatesUseCase', () => {
  it('devuelve tarifa FLAT aplicable', async () => {
    const repo    = makeRepo({ rates: [flatRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 30, 500);

    expect(result).toHaveLength(1);
    expect(result[0].amount).toBe(4.99);
  });

  it('devuelve envío gratis cuando el carrito supera el umbral FREE_ABOVE', async () => {
    const repo    = makeRepo({ rates: [freeAboveRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 60, 500);

    expect(result[0].amount).toBe(0);
  });

  it('no devuelve FREE_ABOVE si el carrito no supera el umbral', async () => {
    const repo    = makeRepo({ rates: [freeAboveRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 30, 500);

    expect(result).toHaveLength(0);
  });

  it('calcula tarifa BY_WEIGHT según el peso', async () => {
    const repo    = makeRepo({ rates: [weightRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 10, 800);

    expect(result[0].amount).toBe(3.99);
  });

  it('no devuelve BY_WEIGHT si el peso supera todas las reglas', async () => {
    const repo    = makeRepo({ rates: [weightRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 10, 9999);

    expect(result).toHaveLength(0);
  });

  it('ordena las tarifas por precio ascendente', async () => {
    const repo    = makeRepo({ rates: [flatRate, freeAboveRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 60, 500);

    expect(result[0].amount).toBe(0);
    expect(result[1].amount).toBe(4.99);
  });

  it('omite tarifas inactivas', async () => {
    const inactiveRate = { ...flatRate, isActive: false };
    const repo    = makeRepo({ rates: [inactiveRate] });
    const useCase = new GetShippingRatesUseCase(repo);

    const result = await useCase.execute(STORE_ID, 10, 500);

    expect(result).toHaveLength(0);
  });
});

// ─── CreateShipmentUseCase ────────────────────────────────────────────────────

describe('CreateShipmentUseCase', () => {
  it('OWNER puede crear un envío con el provider', async () => {
    const repo     = makeRepo();
    const roleRepo = makeRoleRepo('OWNER');
    const provider = makeProvider();
    const useCase  = new CreateShipmentUseCase(repo, roleRepo, () => provider);

    const result = await useCase.execute('owner-id', STORE_ID, 'MANUAL', shipRequest);

    expect(result.trackingNumber).toBe('TRK123');
    expect(provider.createShipment).toHaveBeenCalledOnce();
  });

  it('lanza ForbiddenError si no es OWNER/STAFF', async () => {
    const useCase = new CreateShipmentUseCase(makeRepo(), makeRoleRepo('CUSTOMER'), makeProvider);

    await expect(
      useCase.execute('user-id', STORE_ID, 'MANUAL', shipRequest),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lanza ShippingConfigNotFoundError si no hay configuración', async () => {
    const repo     = makeRepo({ config: null });
    const useCase  = new CreateShipmentUseCase(repo, makeRoleRepo('OWNER'), makeProvider);

    await expect(
      useCase.execute('owner-id', STORE_ID, 'MANUAL', shipRequest),
    ).rejects.toBeInstanceOf(ShippingConfigNotFoundError);
  });
});

// ─── GetTrackingUseCase ───────────────────────────────────────────────────────

describe('GetTrackingUseCase', () => {
  it('devuelve los eventos de tracking del provider', async () => {
    const repo     = makeRepo();
    const provider = makeProvider();
    const useCase  = new GetTrackingUseCase(repo, () => provider);

    const events = await useCase.execute(STORE_ID, 'MANUAL', 'TRK123');

    expect(events).toHaveLength(1);
    expect(events[0].status).toBe('En tránsito');
  });

  it('lanza ShippingConfigNotFoundError si no hay config', async () => {
    const repo    = makeRepo({ config: null });
    const useCase = new GetTrackingUseCase(repo, makeProvider);

    await expect(
      useCase.execute(STORE_ID, 'MANUAL', 'TRK123'),
    ).rejects.toBeInstanceOf(ShippingConfigNotFoundError);
  });
});

// ─── UpsertShippingConfigUseCase ──────────────────────────────────────────────

describe('UpsertShippingConfigUseCase', () => {
  it('OWNER puede guardar la configuración de un transportista', async () => {
    const repo    = makeRepo();
    const useCase = new UpsertShippingConfigUseCase(repo, makeRoleRepo('OWNER'));

    await useCase.execute('owner-id', STORE_ID, { carrier: 'MANUAL', isActive: true });

    expect(repo.upsertConfig).toHaveBeenCalledOnce();
  });

  it('CUSTOMER no puede configurar envíos', async () => {
    const useCase = new UpsertShippingConfigUseCase(makeRepo(), makeRoleRepo('CUSTOMER'));

    await expect(
      useCase.execute('user-id', STORE_ID, { carrier: 'MANUAL' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

// ─── Rate CRUD ────────────────────────────────────────────────────────────────

describe('CreateShippingRateUseCase', () => {
  it('OWNER puede crear una tarifa de envío', async () => {
    const repo    = makeRepo();
    const useCase = new CreateShippingRateUseCase(repo, makeRoleRepo('OWNER'));

    await useCase.execute('owner-id', STORE_ID, { name: 'Estándar', rateType: 'FLAT', flatAmount: 5 });

    expect(repo.createRate).toHaveBeenCalledOnce();
  });

  it('sin rol no puede crear tarifas', async () => {
    const useCase = new CreateShippingRateUseCase(makeRepo(), makeRoleRepo(null));

    await expect(
      useCase.execute('user-id', STORE_ID, { name: 'X', rateType: 'FLAT', flatAmount: 5 }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('DeleteShippingRateUseCase', () => {
  it('OWNER puede eliminar una tarifa', async () => {
    const repo    = makeRepo();
    const useCase = new DeleteShippingRateUseCase(repo, makeRoleRepo('OWNER'));

    await useCase.execute('owner-id', STORE_ID, RATE_ID);

    expect(repo.deleteRate).toHaveBeenCalledWith(RATE_ID, STORE_ID);
  });

  it('CUSTOMER no puede eliminar tarifas', async () => {
    const useCase = new DeleteShippingRateUseCase(makeRepo(), makeRoleRepo('CUSTOMER'));

    await expect(useCase.execute('user-id', STORE_ID, RATE_ID)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
