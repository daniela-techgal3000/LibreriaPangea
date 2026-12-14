import ResponsiveNav from './ResponsiveNav';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';

const AdminNavbar = () => {
  const { user, logout } = useAuth();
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
    <ResponsiveNav admin brand={
      <Link
        to="/admin"
        className="min-w-0 flex-1 text-[15px] min-[360px]:text-base text-pangea-red sm:text-xl xl:flex-none"
      >
        PANGEA | Administración
      </Link>
    }>
      <Link to="/admin/libros" className="hover:text-pangea-red">Libros</Link>
      <Link to="/admin/autores" className="hover:text-pangea-red">Autores</Link>
      <Link to="/admin/categorias" className="hover:text-pangea-red">Categorías</Link>
      <Link to="/admin/estadisticas" className="hover:text-pangea-red">Estadísticas</Link>

      <Link
        to="/"
        className="xl:ml-auto hover:text-pangea-red"
      >
        Ver sitio web
      </Link>

      <span className="min-w-0 max-w-full text-sm xl:truncate" title={user?.name}>
        Hola, {user?.name}
      </span>

      <button
        onClick={handleLogout}
        className="hover:text-pangea-red
                   transition-colors"
      >
        Cerrar sesión
      </button>
    </ResponsiveNav>
  );
};

export default AdminNavbar;
