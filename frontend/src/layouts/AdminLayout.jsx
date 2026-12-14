
import { Outlet } from 'react-router';
import AdminNavbar from '../components/AdminNavbar';

const AdminLayout = () => {
  return (
    <div className="flex flex-col min-h-screen bg-gray-50">

      <AdminNavbar />

      <main className="min-w-0 flex-1 w-full">
        <Outlet />
      </main>

    </div>
  );
};

export default AdminLayout;
