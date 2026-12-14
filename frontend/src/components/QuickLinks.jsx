import { Link } from 'react-router';
import { FaBookReader, FaTruck } from 'react-icons/fa';
import { HiMapPin } from 'react-icons/hi2';

const quickLinks = [
  {
    id: 'espacio-de-estudio',
    icon: FaBookReader,
    title: 'Espacio de estudio',
    description: 'Un espacio para aprender, leer y estudiar con conexión Wi-Fi.',
  },
  {
    id: 'envios',
    icon: FaTruck,
    title: 'Envíos a toda Bolivia',
    description: 'Tus libros favoritos, estés donde estés.',
  },
  {
    id: 'visitanos',
    icon: HiMapPin,
    title: 'Visítanos',
    description: 'Descubre nuestro espacio y encuentra tu próximo libro.',
  },
];

export default function QuickLinks() {
  return (
    <section aria-label="Servicios de Pangea" className="border-b border-gray-200 bg-[#f8f6f0] py-12">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-5 sm:grid-cols-2 sm:px-6 md:px-12 lg:grid-cols-3">
        {quickLinks.map(({ id, icon: Icon, title, description }) => (
          <Link key={id} to={`/conocenos#${id}`}
            className="group flex flex-col items-center text-center sm:px-4 lg:border-r lg:border-gray-300/60 lg:last:border-0">
            <Icon aria-hidden="true" className="mb-3 text-4xl text-pangea-red" />
            <h3 className="mb-2 text-xl text-gray-900 group-hover:text-red-700">{title}</h3>
            <p className="mb-4 max-w-xs text-sm leading-relaxed text-gray-600">{description}</p>
            <span className="h-[2px] w-8 bg-pangea-red" />
          </Link>
        ))}
      </div>
    </section>
  );
}
