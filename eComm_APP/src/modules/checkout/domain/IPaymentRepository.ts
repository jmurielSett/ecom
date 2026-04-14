// ─── Payment Config ───────────────────────────────────────────────────────────

export interface PaymentConfigRecord {
  id: string;
  storeId: string;
  stripeAccountId: string | null;
  stripeOnboardingCompleted: boolean;
  applicationFeePct: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertPaymentConfigInput {
  stripeAccountId?: string | null;
  stripeOnboardingCompleted?: boolean;
  applicationFeePct?: number;
}

// ─── Repository ───────────────────────────────────────────────────────────────

export interface IPaymentRepository {
  getConfig(storeId: string): Promise<PaymentConfigRecord | null>;
  getConfigByStripeAccountId(stripeAccountId: string): Promise<PaymentConfigRecord | null>;
  upsertConfig(storeId: string, input: UpsertPaymentConfigInput): Promise<PaymentConfigRecord>;
}
