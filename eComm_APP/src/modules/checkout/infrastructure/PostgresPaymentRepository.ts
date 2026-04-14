import { query } from '../../../shared/db/index.js';
import type {
    IPaymentRepository,
    PaymentConfigRecord,
    UpsertPaymentConfigInput,
} from '../domain/IPaymentRepository.js';

type RawRow = Record<string, unknown>;

function rowToConfig(r: RawRow): PaymentConfigRecord {
  return {
    id:                        r.id                          as string,
    storeId:                   r.store_id                    as string,
    stripeAccountId:           (r.stripe_account_id          as string | null) ?? null,
    stripeOnboardingCompleted: r.stripe_onboarding_completed as boolean,
    applicationFeePct:         parseFloat(r.application_fee_pct as string),
    createdAt:                 new Date(r.created_at as string),
    updatedAt:                 new Date(r.updated_at as string),
  };
}

export class PostgresPaymentRepository implements IPaymentRepository {
  async getConfig(storeId: string): Promise<PaymentConfigRecord | null> {
    const result = await query<RawRow>(
      `SELECT * FROM payment_configs WHERE store_id = $1 LIMIT 1`,
      [storeId],
    );
    return result.rows[0] ? rowToConfig(result.rows[0]) : null;
  }

  async getConfigByStripeAccountId(stripeAccountId: string): Promise<PaymentConfigRecord | null> {
    const result = await query<RawRow>(
      `SELECT * FROM payment_configs WHERE stripe_account_id = $1 LIMIT 1`,
      [stripeAccountId],
    );
    return result.rows[0] ? rowToConfig(result.rows[0]) : null;
  }

  async upsertConfig(storeId: string, input: UpsertPaymentConfigInput): Promise<PaymentConfigRecord> {
    const result = await query<RawRow>(
      `INSERT INTO payment_configs (store_id, stripe_account_id, stripe_onboarding_completed, application_fee_pct)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (store_id) DO UPDATE SET
         stripe_account_id            = COALESCE(EXCLUDED.stripe_account_id,            payment_configs.stripe_account_id),
         stripe_onboarding_completed  = COALESCE(EXCLUDED.stripe_onboarding_completed,  payment_configs.stripe_onboarding_completed),
         application_fee_pct          = COALESCE(EXCLUDED.application_fee_pct,          payment_configs.application_fee_pct),
         updated_at                   = NOW()
       RETURNING *`,
      [
        storeId,
        input.stripeAccountId          ?? null,
        input.stripeOnboardingCompleted ?? null,
        input.applicationFeePct         ?? null,
      ],
    );
    return rowToConfig(result.rows[0]);
  }
}
