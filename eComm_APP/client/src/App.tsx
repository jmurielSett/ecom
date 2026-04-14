import { Suspense } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Spinner } from './components/ui/Spinner';
import { AuthProvider } from './hooks/useAuth';
import { resolveStoreSlug } from './hooks/useStore';
import { createRouter } from './router';

const storeSlug = resolveStoreSlug() ?? 'tienda';
const router = createRouter(storeSlug);

export default function App() {
  return (
    <AuthProvider>
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-screen">
            <Spinner size="lg" />
          </div>
        }
      >
        <RouterProvider router={router} />
      </Suspense>
    </AuthProvider>
  );
}
