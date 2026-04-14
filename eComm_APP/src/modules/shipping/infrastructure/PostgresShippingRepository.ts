import { query } from '../../../shared/db/index.js';
import { decrypt, encrypt } from '../../../shared/security/encryption.js';
import type {
    CreateRateInput,
    IShippingRepository,
    ShippingCarrier,
    ShippingConfig,
    ShippingConfigRecord,
    ShippingRateRecord,
    UpsertShippingConfigInput,
    WeightRule,
} from '../domain/IShippingRepository.js';

type RawRow = Record<string, unknown>;

const MASK = '••••••••';

function rowToConfigRecord(r: RawRow): ShippingConfigRecord {
  return {
    id:            r.id             as string,
    storeId:       r.store_id       as string,
    carrier:       r.carrier        as ShippingCarrier,
    // Siempre enmascarado para el panel de admin
    apiKey:        r.api_key        ? MASK : null,
    apiSecret:     r.api_secret     ? MASK : null,
    apiEndpoint:   (r.api_endpoint  as string | null) ?? null,
    accountNumber: (r.account_number as string | null) ?? null,
    isActive:      r.is_active      as boolean,
    createdAt:     new Date(r.created_at as string),
    updatedAt:     new Date(r.updated_at as string),
  };
}

function rowToConfig(r: RawRow): ShippingConfig {
  return {
    carrier:       r.carrier        as ShippingCarrier,
    apiKey:        r.api_key        ? decrypt(r.api_key as string)        : null,
    apiSecret:     r.api_secret     ? decrypt(r.api_secret as string)     : null,
    apiEndpoint:   (r.api_endpoint  as string | null) ?? null,
    accountNumber: (r.account_number as string | null) ?? null,
  };
}

function rowToRate(r: RawRow): ShippingRateRecord {
  return {
    id:               r.id                  as string,
    storeId:          r.store_id            as string,
    shippingConfigId: (r.shipping_config_id as string | null) ?? null,
    name:             r.name                as string,
    rateType:         r.rate_type           as ShippingRateRecord['rateType'],
    flatAmount:       r.flat_amount         !== null ? Number(r.flat_amount)       : null,
    freeAboveAmount:  r.free_above_amount   !== null ? Number(r.free_above_amount) : null,
    weightRules:      r.weight_rules        ? (r.weight_rules as WeightRule[])     : null,
    minDays:          r.min_days            !== null ? Number(r.min_days)          : null,
    maxDays:          r.max_days            !== null ? Number(r.max_days)          : null,
    isActive:         r.is_active           as boolean,
    sortOrder:        r.sort_order          as number,
  };
}

export class PostgresShippingRepository implements IShippingRepository {
  // ── Config ──────────────────────────────────────────────────────────────────

  async getConfig(storeId: string, carrier: ShippingCarrier): Promise<ShippingConfig | null> {
    const result = await query<RawRow>(
      `SELECT * FROM shipping_configs WHERE store_id = $1 AND carrier = $2 LIMIT 1`,
      [storeId, carrier],
    );
    return result.rows[0] ? rowToConfig(result.rows[0]) : null;
  }

  async getConfigRecord(storeId: string, carrier: ShippingCarrier): Promise<ShippingConfigRecord | null> {
    const result = await query<RawRow>(
      `SELECT * FROM shipping_configs WHERE store_id = $1 AND carrier = $2 LIMIT 1`,
      [storeId, carrier],
    );
    return result.rows[0] ? rowToConfigRecord(result.rows[0]) : null;
  }

  async listConfigs(storeId: string): Promise<ShippingConfigRecord[]> {
    const result = await query<RawRow>(
      `SELECT * FROM shipping_configs WHERE store_id = $1 ORDER BY carrier`,
      [storeId],
    );
    return result.rows.map(rowToConfigRecord);
  }

  async upsertConfig(storeId: string, input: UpsertShippingConfigInput): Promise<ShippingConfigRecord> {
    const encryptedApiKey    = input.apiKey    ? encrypt(input.apiKey)    : null;
    const encryptedApiSecret = input.apiSecret ? encrypt(input.apiSecret) : null;

    const result = await query<RawRow>(
      `INSERT INTO shipping_configs (store_id, carrier, api_key, api_secret, api_endpoint, account_number, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (store_id, carrier) DO UPDATE SET
         api_key        = COALESCE(EXCLUDED.api_key,        shipping_configs.api_key),
         api_secret     = COALESCE(EXCLUDED.api_secret,     shipping_configs.api_secret),
         api_endpoint   = COALESCE(EXCLUDED.api_endpoint,   shipping_configs.api_endpoint),
         account_number = COALESCE(EXCLUDED.account_number, shipping_configs.account_number),
         is_active      = EXCLUDED.is_active,
         updated_at     = NOW()
       RETURNING *`,
      [
        storeId,
        input.carrier,
        encryptedApiKey,
        encryptedApiSecret,
        input.apiEndpoint ?? null,
        input.accountNumber ?? null,
        input.isActive ?? true,
      ],
    );
    return rowToConfigRecord(result.rows[0]);
  }

  // ── Rates ───────────────────────────────────────────────────────────────────

  async listRates(storeId: string): Promise<ShippingRateRecord[]> {
    const result = await query<RawRow>(
      `SELECT * FROM shipping_rates WHERE store_id = $1 ORDER BY sort_order, name`,
      [storeId],
    );
    return result.rows.map(rowToRate);
  }

  async createRate(input: CreateRateInput): Promise<ShippingRateRecord> {
    const result = await query<RawRow>(
      `INSERT INTO shipping_rates
         (store_id, shipping_config_id, name, rate_type, flat_amount, free_above_amount, weight_rules, min_days, max_days, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        input.storeId,
        input.shippingConfigId ?? null,
        input.name,
        input.rateType,
        input.flatAmount       ?? null,
        input.freeAboveAmount  ?? null,
        input.weightRules      ? JSON.stringify(input.weightRules) : null,
        input.minDays          ?? null,
        input.maxDays          ?? null,
        input.sortOrder        ?? 0,
      ],
    );
    return rowToRate(result.rows[0]);
  }

  async updateRate(
    rateId: string,
    storeId: string,
    input: Partial<Omit<CreateRateInput, 'storeId'>>,
  ): Promise<ShippingRateRecord> {
    const sets: string[] = [];
    const params: unknown[] = [rateId, storeId];

    const add = (col: string, val: unknown): void => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (input.name              !== undefined) add('name',               input.name);
    if (input.shippingConfigId  !== undefined) add('shipping_config_id', input.shippingConfigId ?? null);
    if (input.rateType          !== undefined) add('rate_type',          input.rateType);
    if (input.flatAmount        !== undefined) add('flat_amount',        input.flatAmount ?? null);
    if (input.freeAboveAmount   !== undefined) add('free_above_amount',  input.freeAboveAmount ?? null);
    if (input.weightRules       !== undefined) add('weight_rules',       input.weightRules ? JSON.stringify(input.weightRules) : null);
    if (input.minDays           !== undefined) add('min_days',           input.minDays ?? null);
    if (input.maxDays           !== undefined) add('max_days',           input.maxDays ?? null);
    if (input.sortOrder         !== undefined) add('sort_order',         input.sortOrder);

    sets.push('updated_at = NOW()');

    const result = await query<RawRow>(
      `UPDATE shipping_rates SET ${sets.join(', ')} WHERE id = $1 AND store_id = $2 RETURNING *`,
      params,
    );
    return rowToRate(result.rows[0]);
  }

  async deleteRate(rateId: string, storeId: string): Promise<void> {
    await query(
      `DELETE FROM shipping_rates WHERE id = $1 AND store_id = $2`,
      [rateId, storeId],
    );
  }
}
