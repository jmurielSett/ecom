// ─── Base ─────────────────────────────────────────────────────────────────────

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('Invalid email or password');
  }
}

export class EmailAlreadyExistsError extends DomainError {
  constructor(email: string) {
    super(`Email already registered: ${email}`);
  }
}

export class UserNotFoundError extends DomainError {
  constructor() {
    super('User not found');
  }
}

export class EmailNotVerifiedError extends DomainError {
  constructor() {
    super('Email address has not been verified');
  }
}

export class InvalidTokenError extends DomainError {
  constructor() {
    super('Invalid or expired token');
  }
}

// ─── Tenant ───────────────────────────────────────────────────────────────────

export class StoreNotFoundError extends DomainError {
  constructor(slug: string) {
    super(`Store not found: ${slug}`);
  }
}

export class StoreInactiveError extends DomainError {
  constructor() {
    super('This store is currently inactive');
  }
}

export class SlugAlreadyExistsError extends DomainError {
  constructor(slug: string) {
    super(`Slug already in use: ${slug}`);
  }
}

// ─── Products ─────────────────────────────────────────────────────────────────

export class ProductNotFoundError extends DomainError {
  constructor() {
    super('Product not found');
  }
}

export class InsufficientStockError extends DomainError {
  constructor(available: number, requested: number) {
    super(`Insufficient stock: requested ${requested}, available ${available}`);
  }
}

// ─── Orders ───────────────────────────────────────────────────────────────────

export class OrderNotFoundError extends DomainError {
  constructor() {
    super('Order not found');
  }
}

export class InvalidOrderTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(`Cannot transition order from ${from} to ${to}`);
  }
}

// ─── Authorization ────────────────────────────────────────────────────────────

export class UnauthorizedError extends DomainError {
  constructor() {
    super('Authentication required');
  }
}

export class ForbiddenError extends DomainError {
  constructor() {
    super('You do not have permission to perform this action');
  }
}
