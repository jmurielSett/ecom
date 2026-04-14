export interface ReviewRecord {
  id: string;
  storeId: string;
  productId: string;
  userId: string;
  orderId: string | null;
  rating: number;
  title: string | null;
  body: string | null;
  isVerified: boolean;
  isApproved: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReviewInput {
  storeId: string;
  productId: string;
  userId: string;
  orderId?: string;
  rating: number;
  title?: string;
  body?: string;
}

export interface ReviewFilters {
  productId?: string;
  userId?: string;
  isApproved?: boolean;
  page?: number;
  limit?: number;
}

export interface ReviewPage {
  items: ReviewRecord[];
  total: number;
  page: number;
  limit: number;
}

export interface IReviewRepository {
  /** Crea una reseña. Lanza error si el usuario ya reseñó este producto */
  create(input: CreateReviewInput): Promise<ReviewRecord>;
  findById(id: string, storeId: string): Promise<ReviewRecord | null>;
  listByProduct(productId: string, storeId: string, filters: ReviewFilters): Promise<ReviewPage>;
  listByStore(storeId: string, filters: ReviewFilters): Promise<ReviewPage>;
  /** Solo el propietario de la reseña puede actualizarla, y solo si no está aprobada */
  update(id: string, storeId: string, userId: string, input: { rating?: number; title?: string; body?: string }): Promise<ReviewRecord>;
  /** Moderación: OWNER/STAFF aprueban o rechazan */
  setApproved(id: string, storeId: string, isApproved: boolean): Promise<ReviewRecord>;
  delete(id: string, storeId: string, userId: string): Promise<void>;
  /** Verifica si el usuario ha comprado el producto (para marcar is_verified) */
  hasUserPurchasedProduct(userId: string, productId: string, storeId: string): Promise<boolean>;
}
