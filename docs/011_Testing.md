# Estrategia de Testing — eComm Multi-Tenant

## 1. Herramientas

| Herramienta | Uso |
|-------------|-----|
| **Vitest 4.x** | Tests unitarios e integración (backend) |
| **Playwright 1.x** | Tests E2E (flujos completos de usuario en el navegador) |
| **@vitest/coverage-v8** | Reporte de cobertura |
| **supertest** | Llamadas HTTP en tests de integración |
| **testcontainers** | PostgreSQL y Redis reales en Docker para tests de integración |

---

## 2. Tipos de tests y cobertura esperada

| Tipo | Qué testea | Cobertura objetivo |
|------|-----------|-------------------|
| **Unitario** | Use cases, lógica de dominio, calculators | >80% líneas en `domain/` |
| **Integración** | Repositorios PostgreSQL reales, APIs tRPC/REST | Todos los endpoints críticos |
| **E2E** | Flujos completos: cComprar producto, admin gestiona pedido | Flujos core (happy path + error) |

---

## 3. Estructura de tests

```
tests/
├── unit/
│   ├── domain/
│   │   ├── usecases/
│   │   │   ├── checkout/
│   │   │   │   ├── CreatePaymentIntentUseCase.test.ts
│   │   │   │   └── GetShippingRatesUseCase.test.ts
│   │   │   ├── products/
│   │   │   │   ├── CreateProductUseCase.test.ts
│   │   │   │   └── UpdateProductUseCase.test.ts
│   │   │   ├── orders/
│   │   │   │   └── UpdateOrderStatusUseCase.test.ts
│   │   │   └── auth/
│   │   │       ├── LoginUseCase.test.ts
│   │   │       └── RefreshTokenUseCase.test.ts
│   │   └── services/
│   │       ├── ShippingRateCalculator.test.ts
│   │       └── OrderNumberGenerator.test.ts
│   └── infrastructure/
│       └── security/
│           └── Encryption.test.ts
│
├── integration/
│   ├── repositories/
│   │   ├── PostgresProductRepository.test.ts
│   │   ├── PostgresOrderRepository.test.ts
│   │   └── PostgresCartRepository.test.ts
│   ├── trpc/
│   │   ├── storefront.test.ts       # GET productos, categorías
│   │   ├── cart.test.ts             # Añadir/modificar/quitar items
│   │   ├── checkout.test.ts         # Crear intent, confirmar pedido
│   │   ├── admin.products.test.ts   # CRUD productos
│   │   └── admin.orders.test.ts     # Gestión de pedidos
│   └── webhooks/
│       └── stripe.test.ts           # Simular eventos Stripe
│
└── e2e/
    ├── storefront/
    │   ├── browse-and-buy.spec.ts    # Navegar + comprar un producto
    │   └── account.spec.ts          # Registro, login, ver pedidos
    └── admin/
        ├── manage-product.spec.ts   # Admin: crear/editar producto
        └── manage-order.spec.ts     # Admin: gestionar pedido
```

---

## 4. Configuración de Vitest

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/scripts/**', 'src/**/*.d.ts']
    },
    // Tests de integración en secuencia (comparten BD de test)
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true   // los tests de integración comparten proceso
      }
    }
  }
});
```

---

## 5. Setup de tests

```typescript
// tests/setup.ts
import { beforeAll, afterAll, beforeEach } from 'vitest';
import { testDb } from './helpers/testDb';

beforeAll(async () => {
  await testDb.connect();   // conectar a PG_DATABASE_TEST
  await testDb.migrate();   // aplicar migraciones
});

afterAll(async () => {
  await testDb.close();
});

beforeEach(async () => {
  await testDb.truncateAll();  // limpiar datos entre tests
});
```

---

## 6. Helpers de testing reutilizables

```typescript
// tests/helpers/factories.ts
// Factoría de datos de prueba

export const createStore = (overrides?: Partial<CreateStoreInput>) =>
  testDb.insertStore({
    slug: 'test-store',
    name: 'Test Store',
    currency: 'EUR',
    locale: 'es-ES',
    status: 'ACTIVE',
    ...overrides
  });

export const createProduct = (storeId: string, overrides?: Partial<CreateProductInput>) =>
  testDb.insertProduct({
    storeId,
    name: 'Jamón Gran Reserva',
    slug: 'jamon-gran-reserva',
    basePrice: 198.00,
    isActive: true,
    ...overrides
  });

export const createUser = (overrides?: Partial<CreateUserInput>) =>
  testDb.insertUser({
    email: `test-${Date.now()}@example.com`,
    passwordHash: '$2b$12$...',   // bcrypt de "Password123!"
    emailVerified: true,
    ...overrides
  });

export const createAuthContext = (user: User, store: Store, role: StoreRole) =>
  createTRPCContext({ user, store });
```

---

## 7. Ejemplo de test unitario — Use Case

```typescript
// tests/unit/domain/usecases/checkout/GetShippingRatesUseCase.test.ts

describe('GetShippingRatesUseCase', () => {
  it('devuelve tarifa plana cuando el importe del carrito es menor al umbral', () => {
    const rates: ShippingRate[] = [
      { id: '1', name: 'Estándar', rateType: 'FLAT', flatAmount: 6.90, ... },
      { id: '2', name: 'Gratis desde 50€', rateType: 'FREE_ABOVE', freeAboveAmount: 50, ... }
    ];
    
    const result = calculateApplicableRates(rates, { cartTotal: 30, weightGrams: 1000 });
    
    expect(result).toHaveLength(1);  // solo la tarifa plana aplica
    expect(result[0]).toMatchObject({ id: '1', amount: 6.90 });
  });

  it('devuelve envío gratis cuando el carrito supera el umbral', () => {
    const rates: ShippingRate[] = [
      { id: '1', name: 'Estándar', rateType: 'FLAT', flatAmount: 6.90, ... },
      { id: '2', name: 'Gratis desde 50€', rateType: 'FREE_ABOVE', freeAboveAmount: 50, ... }
    ];
    
    const result = calculateApplicableRates(rates, { cartTotal: 55, weightGrams: 1000 });
    
    // Ambas aplican: la estándar y la gratuita
    expect(result).toHaveLength(2);
    const freeRate = result.find(r => r.id === '2');
    expect(freeRate?.amount).toBe(0);
  });
});
```

---

## 8. Ejemplo de test de integración — tRPC router

```typescript
// tests/integration/trpc/cart.test.ts

describe('cart tRPC router', () => {
  let store: Store;
  let product: Product;
  let variant: ProductVariant;

  beforeEach(async () => {
    store = await createStore();
    product = await createProduct(store.id);
    variant = await createVariant(product.id, { stock: 10, price: 198.00 });
  });

  describe('cart.addItem', () => {
    it('crea un carrito nuevo y añade el item para un guest', async () => {
      const caller = createGuestCaller({ store });
      
      const result = await caller.cart.addItem({
        storeSlug: store.slug,
        productVariantId: variant.id,
        quantity: 2
      });
      
      expect(result.cart.items).toHaveLength(1);
      expect(result.cart.items[0].quantity).toBe(2);
      expect(result.cart.subtotal).toBe(396.00);
    });

    it('rechaza añadir más cantidad que el stock disponible', async () => {
      const caller = createGuestCaller({ store });
      
      await expect(
        caller.cart.addItem({ storeSlug: store.slug, productVariantId: variant.id, quantity: 15 })
      ).rejects.toMatchObject({ code: 'UNPROCESSABLE_CONTENT' });
    });
  });
});
```

---

## 9. Tests E2E con Playwright

```typescript
// tests/e2e/storefront/browse-and-buy.spec.ts

test('un guest puede añadir un producto al carrito y completar el checkout', async ({ page }) => {
  await page.goto('/test-store');
  
  // Navegar al catálogo
  await page.click('text=Ver productos');
  await expect(page).toHaveURL(/.*\/productos/);
  
  // Click en primer producto
  await page.click('.product-card:first-child');
  await expect(page.locator('h1')).toBeVisible();
  
  // Añadir al carrito
  await page.click('button:has-text("Añadir al carrito")');
  await expect(page.locator('[data-testid="cart-badge"]')).toHaveText('1');
  
  // Ir al checkout
  await page.click('[data-testid="cart-icon"]');
  await page.click('text=Tramitar pedido');
  
  // Rellenar dirección
  await page.fill('[name="email"]', 'cliente@test.com');
  await page.fill('[name="firstName"]', 'Ana');
  await page.fill('[name="lastName"]', 'García');
  await page.fill('[name="addressLine1"]', 'Calle Mayor 1');
  await page.fill('[name="city"]', 'Madrid');
  await page.fill('[name="postalCode"]', '28001');
  await page.click('button:has-text("Continuar")');
  
  // Seleccionar envío
  await page.click('.shipping-rate:first-child');
  await page.click('button:has-text("Continuar")');
  
  // Pagar (Stripe test card)
  await page.frameLocator('[data-testid="stripe-card"]').fill('[name="cardnumber"]', '4242424242424242');
  // ...etc
  
  await expect(page).toHaveURL(/.*\/confirmacion/);
  await expect(page.locator('[data-testid="order-number"]')).toBeVisible();
});
```

---

## 10. Comandos de testing

```bash
# Todos los tests unitarios e integración
npm test

# En modo watch (desarrollo)
npm run test:watch

# Con coverage
npm run test:coverage

# Solo E2E (requiere app corriendo)
npm run test:e2e

# E2E con UI interactivo de Playwright
npm run test:e2e -- --ui

# Un archivo específico
npx vitest run tests/unit/domain/usecases/checkout/GetShippingRatesUseCase.test.ts
```

---

## 11. Mocks de servicios externos en tests

```typescript
// tests/mocks/stripe.ts
vi.mock('stripe', () => ({
  default: vi.fn().mockImplementation(() => ({
    paymentIntents: {
      create: vi.fn().mockResolvedValue({
        id: 'pi_test_123',
        client_secret: 'pi_test_123_secret_xxx',
        status: 'requires_payment_method'
      })
    }
  }))
}));

// tests/mocks/nodemailer.ts
vi.mock('nodemailer', () => ({
  createTransport: vi.fn().mockReturnValue({
    sendMail: vi.fn().mockResolvedValue({ messageId: 'test-message-id' })
  })
}));
```
