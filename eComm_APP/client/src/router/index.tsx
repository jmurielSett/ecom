import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AdminLayout } from '../components/layout/AdminLayout';
import { StorefrontLayout } from '../components/layout/StorefrontLayout';

// ── Storefront pages (lazy) ────────────────────────────────────────────────
import { lazy } from 'react';

const StorefrontHome     = lazy(() => import('../pages/storefront/HomePage'));
const ProductListPage    = lazy(() => import('../pages/storefront/ProductListPage'));
const ProductDetailPage  = lazy(() => import('../pages/storefront/ProductDetailPage'));
const CartPage           = lazy(() => import('../pages/storefront/CartPage'));
const CheckoutPage       = lazy(() => import('../pages/storefront/CheckoutPage'));
const OrderConfirmPage   = lazy(() => import('../pages/storefront/OrderConfirmPage'));
const LoginPage          = lazy(() => import('../pages/storefront/LoginPage'));
const RegisterPage       = lazy(() => import('../pages/storefront/RegisterPage'));
const MyOrdersPage       = lazy(() => import('../pages/storefront/MyOrdersPage'));
const OrderDetailPage    = lazy(() => import('../pages/storefront/OrderDetailPage'));

// ── Admin pages (lazy) ────────────────────────────────────────────────────
const AdminDashboard         = lazy(() => import('../pages/admin/DashboardPage'));
const AdminOrdersPage        = lazy(() => import('../pages/admin/OrdersPage'));
const AdminOrderDetailPage   = lazy(() => import('../pages/admin/OrderDetailPage'));
const AdminProductsPage      = lazy(() => import('../pages/admin/ProductsPage'));
const AdminCategoriesPage    = lazy(() => import('../pages/admin/CategoriesPage'));
const AdminReviewsPage       = lazy(() => import('../pages/admin/ReviewsPage'));
const AdminNewsletterPage    = lazy(() => import('../pages/admin/NewsletterPage'));
const AdminConfigStorePage   = lazy(() => import('../pages/admin/config/StoreConfigPage'));
const AdminConfigPaymentsPage = lazy(() => import('../pages/admin/config/PaymentsConfigPage'));
const AdminConfigShippingPage = lazy(() => import('../pages/admin/config/ShippingConfigPage'));

export function createRouter(storeSlug: string) {
  return createBrowserRouter([
    // ── Storefront ──────────────────────────────────────────────────────
    {
      path: `/${storeSlug}`,
      element: <StorefrontLayout />,
      children: [
        { index: true,                      element: <StorefrontHome /> },
        { path: 'productos',                element: <ProductListPage /> },
        { path: 'productos/:productSlug',   element: <ProductDetailPage /> },
        { path: 'carrito',                  element: <CartPage /> },
        { path: 'checkout',                 element: <CheckoutPage /> },
        { path: 'confirmacion/:orderId',    element: <OrderConfirmPage /> },
        { path: 'login',                    element: <LoginPage /> },
        { path: 'registro',                 element: <RegisterPage /> },
        { path: 'mis-pedidos',              element: <MyOrdersPage /> },
        { path: 'mis-pedidos/:orderId',     element: <OrderDetailPage /> },
      ],
    },

    // ── Admin ────────────────────────────────────────────────────────────
    {
      path: `/${storeSlug}/admin`,
      element: <AdminLayout />,
      children: [
        { index: true,                          element: <Navigate to="dashboard" replace /> },
        { path: 'dashboard',                    element: <AdminDashboard /> },
        { path: 'pedidos',                      element: <AdminOrdersPage /> },
        { path: 'pedidos/:orderId',             element: <AdminOrderDetailPage /> },
        { path: 'productos',                    element: <AdminProductsPage /> },
        { path: 'categorias',                   element: <AdminCategoriesPage /> },
        { path: 'resenas',                      element: <AdminReviewsPage /> },
        { path: 'newsletter',                   element: <AdminNewsletterPage /> },
        { path: 'configuracion/tienda',         element: <AdminConfigStorePage /> },
        { path: 'configuracion/pagos',          element: <AdminConfigPaymentsPage /> },
        { path: 'configuracion/envios',         element: <AdminConfigShippingPage /> },
      ],
    },

    // Redirect root to storeSlug
    { path: '/', element: <Navigate to={`/${storeSlug}`} replace /> },
    { path: '*', element: <Navigate to={`/${storeSlug}`} replace /> },
  ]);
}
