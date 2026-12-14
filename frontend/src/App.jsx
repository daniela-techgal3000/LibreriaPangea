
import './App.css';
import { lazy, Suspense, useLayoutEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router';

import StoreBooks from './components/StoreBooks';
import Home from './components/Home';
import ProtectedRoute from './components/ProtectedRoute';

import Cart from './pages/Cart';
import Conocenos from './pages/Conocenos';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Register from './pages/Register';
import Books from './pages/Books';
import Categories from './pages/Categories';
import Authors from './pages/Authors';

import PublicLayout from './layouts/PublicLayout';
import AdminLayout from './layouts/AdminLayout';

const Dashboard = lazy(() => import('./pages/Dashboard'));

function App() {
  const { pathname, hash, key } = useLocation();

  useLayoutEffect(() => {
    if (!['/', '/catalogo', '/carrito', '/conocenos'].includes(pathname)) return;
    const section = pathname === '/conocenos' && hash && document.getElementById(hash.slice(1));
    if (section) {
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash, key]);

  return (
    <Routes>

      {/* PUBLIC ROUTES */}
      <Route path="/" element={<Home />} />
      <Route element={<PublicLayout />}>
        <Route path="/catalogo" element={<StoreBooks />} />
        <Route element={<ProtectedRoute allowedRoles={['USER']} />}>
          <Route path="/carrito" element={<Cart />} />
        </Route>
        <Route path="/conocenos" element={<Conocenos />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register" element={<Register />} />
      </Route>

      {/* ADMINISTRATIVE ROUTES */}
      <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="libros" replace />} />
          <Route path="libros" element={<Books />} />
          <Route path="categorias" element={<Categories />} />
          <Route path="autores" element={<Authors />} />
          <Route path="estadisticas" element={
            <Suspense fallback={<p className="p-8">Cargando estadísticas…</p>}>
              <Dashboard />
            </Suspense>
          } />
        </Route>
      </Route>

      {/* PAGE NOT FOUND */}
      <Route
        path="*"
        element={<h1 className="p-10">Página no encontrada</h1>}
      />

    </Routes>
  );
}

export default App;

