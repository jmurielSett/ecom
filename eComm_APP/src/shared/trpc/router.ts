import { authRouter } from '../../modules/auth/infrastructure/auth.router';
import { cartRouter } from '../../modules/cart/infrastructure/cart.router';
import { categoriesRouter } from '../../modules/categories/infrastructure/category.router';
import { checkoutRouter } from '../../modules/checkout/infrastructure/checkout.router';
import { newsletterRouter } from '../../modules/newsletter/infrastructure/newsletter.router';
import { ordersRouter } from '../../modules/orders/infrastructure/order.router';
import { platformRouter } from '../../modules/platform/infrastructure/platform.router';
import { productsRouter } from '../../modules/products/infrastructure/product.router';
import { reviewsRouter } from '../../modules/reviews/infrastructure/reviews.router';
import { shippingRouter } from '../../modules/shipping/infrastructure/shipping.router';
import { storesRouter } from '../../modules/stores/infrastructure/store.router';
import { router } from './trpc';

export const appRouter = router({
  auth: authRouter,
  stores: storesRouter,
  categories: categoriesRouter,
  products: productsRouter,
  cart: cartRouter,
  orders: ordersRouter,
  platform: platformRouter,
  reviews: reviewsRouter,
  newsletter: newsletterRouter,
  shipping: shippingRouter,
  checkout: checkoutRouter,
});

export type AppRouter = typeof appRouter;
