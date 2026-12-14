import { FiShoppingCart } from 'react-icons/fi';
import { useCart } from '../context/useCart';
import ResponsiveNav from './ResponsiveNav';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

const linkStyle = 'shrink-0 text-[15px] font-semibold uppercase transition-colors hover:text-pangea-red';

const Navbar = () => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { count, ready } = useCart();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await logout();
    } catch (error) {
      console.error('Error al registrar el cierre de sesión', error);
    } finally {
      navigate('/login', { replace: true });
    }
  }

  return (
    <ResponsiveNav brand={
      <>
        <Link
          to="/"
          className="py-3 text-lg uppercase tracking-wider transition-colors hover:text-pangea-red"
        >
          Inicio
        </Link>
        {ready && <Link to="/carrito" aria-label={`Carrito de compras, ${count} productos`}
          className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 hover:text-pangea-red md:order-last">
          <FiShoppingCart aria-hidden="true" className="size-5" />
          <span aria-live="polite" className="min-w-5 rounded-full bg-pangea-red px-1 text-center text-xs leading-5 text-white">
            {count}
          </span>
        </Link>}
      </>
    }>

      <Link to="/catalogo" className={linkStyle}>
        Catálogo
      </Link>

      <Link to="/conocenos" className={linkStyle}>
        Conócenos
      </Link>

      {isAdmin && (
        <Link
          to="/admin"
          className={linkStyle}
        >
          Administración
        </Link>
      )}

      {isAuthenticated ? (
        <>
          <span className="min-w-0 max-w-full text-sm font-normal md:truncate" title={user.name}>
            Hola, {user.name}
          </span>

          <button
            onClick={handleLogout}
            className={linkStyle}
          >
            Cerrar sesión
          </button>
        </>
      ) : (
        <>
          <Link
            to="/login"
            className={linkStyle}
          >
            Iniciar sesión
          </Link>

          <Link
            to="/register"
            className={linkStyle}
          >
            Registrarse
          </Link>
        </>
      )}
    </ResponsiveNav>
  );
};

export default Navbar;
