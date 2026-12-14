import Footer from '../components/Footer';
import { Outlet } from 'react-router';
import Navbar from '../components/Navbar';
import Topbar from '../components/Topbar';

const PublicLayout = () => {
  return (
    <div className="flex flex-col min-h-screen">
      <Topbar />
      <Navbar /> {/* Siempre se muestra arriba */}

      <main className="flex-1 w-full flex flex-col">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default PublicLayout;
