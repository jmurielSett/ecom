import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useStoreSlug } from '../../hooks/useStore';

const navItems = [
  { label: 'Dashboard',   path: 'dashboard' },
  { label: 'Pedidos',     path: 'pedidos' },
  { label: 'Productos',   path: 'productos' },
  { label: 'Categorías',  path: 'categorias' },
  { label: 'Reseñas',     path: 'resenas' },
  { label: 'Newsletter',  path: 'newsletter' },
];

const configItems = [
  { label: 'Tienda',   path: 'configuracion/tienda' },
  { label: 'Pagos',    path: 'configuracion/pagos' },
  { label: 'Envíos',   path: 'configuracion/envios' },
];

export function AdminLayout() {
  const slug   = useStoreSlug();
  const { user, logout } = useAuth();
  const base   = `/${slug}/admin`;

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar */}
      <aside className="hidden w-60 flex-shrink-0 flex-col bg-gray-900 text-gray-300 md:flex">
        <div className="flex h-16 items-center border-b border-gray-700 px-4">
          <Link to={`/${slug}`} className="text-lg font-bold text-white">eComm Admin</Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-4">
          <ul className="space-y-1">
            {navItems.map(item => (
              <li key={item.path}>
                <NavLink
                  to={`${base}/${item.path}`}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm font-medium transition-colors
                     ${isActive ? 'bg-gray-700 text-white' : 'hover:bg-gray-800 hover:text-white'}`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>

          <p className="mt-6 mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
            Configuración
          </p>
          <ul className="space-y-1">
            {configItems.map(item => (
              <li key={item.path}>
                <NavLink
                  to={`${base}/${item.path}`}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm font-medium transition-colors
                     ${isActive ? 'bg-gray-700 text-white' : 'hover:bg-gray-800 hover:text-white'}`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-gray-700 p-4">
          <p className="truncate text-xs text-gray-400">{user?.email}</p>
          <button
            onClick={logout}
            className="mt-2 text-xs text-gray-400 hover:text-white"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
