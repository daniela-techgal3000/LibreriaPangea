import { Link } from 'react-router';
import { Address, ContactLinks } from './Contact';

export default function Footer() {
  return (
    <footer className="border-t-4 border-pangea-red bg-black text-white">
      <div className="mx-auto max-w-7xl px-5 sm:px-6 md:px-12">
        <div className="grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1.4fr_1fr]">
          <div>
            <Link to="/" className="text-2xl font-bold tracking-wide uppercase">
              Librería <span className="text-pangea-red">Pangea</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-neutral-300">
              Libros para estudiar y leer por gusto. Especialistas en matemáticas, ciencias e ingeniería.
            </p>
          </div>
          <nav aria-label="Pie de página" className="flex flex-col items-start">
            <h2 className="mb-2 text-lg">Explora</h2>
            <Link className="py-2 hover:text-pangea-red" to="/">Inicio</Link>
            <Link className="py-2 hover:text-pangea-red" to="/catalogo">Catálogo</Link>
            <Link className="py-2 hover:text-pangea-red" to="/conocenos">Conócenos</Link>
          </nav>
          <div>
            <h2 className="mb-3 text-lg">Visítanos</h2>
            <div className="text-sm text-neutral-300">
              <Address />
            </div>
          </div>
          <div>
            <h2 className="mb-2 text-lg">Contacto</h2>
            <ContactLinks footer />
          </div>
        </div>
        <p className="border-t border-white/20 py-5 text-xs text-neutral-300">
          © {new Date().getFullYear()} Librería Pangea · La Paz, Bolivia
        </p>
      </div>
    </footer>
  );
}
