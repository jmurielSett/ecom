import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useStoreSlug } from '../../hooks/useStore';
import { Button } from '../ui/Button';

export function StorefrontHeader() {
  const slug = useStoreSlug();
  const { user, logout } = useAuth();
  const { itemCount } = useCart();

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/60">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo / nombre tienda */}
        <Link to={`/${slug}`} className="text-xl font-bold text-gray-900 hover:text-primary-600">
          eComm
        </Link>

        {/* Nav */}
        <nav className="hidden gap-6 md:flex">
          <Link to={`/${slug}/productos`} className="text-sm text-gray-600 hover:text-gray-900">
            Productos
          </Link>
        </nav>

        {/* Acciones */}
        <div className="flex items-center gap-3">
          {/* Icono carrito con badge */}
          <Link
            to={`/${slug}/carrito`}
            className="relative rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            aria-label={`Carrito (${itemCount} artículos)`}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
            </svg>
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-bold text-white">
                {itemCount > 99 ? '99+' : itemCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="flex items-center gap-2">
              <Link to={`/${slug}/mis-pedidos`} className="text-sm text-gray-600 hover:text-gray-900">
                Mis pedidos
              </Link>
              <Button variant="ghost" size="sm" onClick={logout}>
                Salir
              </Button>
            </div>
          ) : (
            <Link to={`/${slug}/login`}>
              <Button variant="secondary" size="sm">Entrar</Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
