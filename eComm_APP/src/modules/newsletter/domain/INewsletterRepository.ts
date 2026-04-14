export interface SubscriberRecord {
  id: string;
  storeId: string;
  email: string;
  firstName: string | null;
  isActive: boolean;
  subscribedAt: Date;
  unsubscribedAt: Date | null;
}

export interface SubscribeInput {
  storeId: string;
  email: string;
  firstName?: string;
}

export interface SubscriberFilters {
  isActive?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface SubscriberPage {
  items: SubscriberRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface INewsletterRepository {
  subscribe(input: SubscribeInput): Promise<SubscriberRecord>;
  unsubscribe(storeId: string, email: string): Promise<void>;
  findByEmail(storeId: string, email: string): Promise<SubscriberRecord | null>;
  listByStore(storeId: string, filters: SubscriberFilters): Promise<SubscriberPage>;
  /** Reactiva un suscriptor que había dado de baja */
  reactivate(storeId: string, email: string): Promise<SubscriberRecord>;
}
