import { Link } from 'react-router-dom';
import { useStoreSlug } from '../../hooks/useStore';

export function StorefrontFooter() {
  const slug = useStoreSlug();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-gray-200 bg-gray-50 mt-auto">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <Link to={`/${slug}`} className="text-lg font-bold text-gray-900">
            eComm
          </Link>
          <nav className="flex gap-6 text-sm text-gray-500">
            <Link to={`/${slug}/productos`} className="hover:text-gray-700">Productos</Link>
          </nav>
          <p className="text-sm text-gray-400">© {year} eComm. Todos los derechos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
