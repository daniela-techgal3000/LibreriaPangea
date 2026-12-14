import { Link } from 'react-router';
import { FiArrowRight, FiBookOpen, FiMapPin, FiTruck, FiWifi } from 'react-icons/fi';
import { Address, ContactLinks } from '../components/Contact';
import shelves from '../assets/pangea-estantes.webp';
import study from '../assets/pangea-estudio.webp';
import books from '../assets/pangea-libros.webp';
import entrance from '../assets/pangea-entrada.webp';

function Story({ id, title, icon: Icon, photo, alt, position = '', reverse = false, children }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={id + '-title'}
      className={reverse ? 'bg-[#f8f6f0]' : 'bg-white'}>
      <div className="mx-auto grid max-w-6xl items-center gap-7 px-5 py-10 sm:px-6 md:grid-cols-2 md:gap-10 md:px-12 md:py-14 lg:gap-16">
        <img src={photo} alt={alt} loading="lazy" width="576" height="1024"
          className={`aspect-[4/3] w-full rounded-xl object-cover shadow-sm ${position} ${reverse ? 'md:order-last' : ''}`} />
        <div className="min-w-0">
          <Icon aria-hidden="true" className="mb-4 size-8 text-pangea-red" />
          <h2 id={id + '-title'} className="mb-4 text-3xl leading-tight text-neutral-950 sm:text-4xl">
            {title}
          </h2>
          <div className="space-y-4 text-base leading-relaxed text-neutral-700">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Conocenos() {
  return (
    <>
      <div className="bg-[#171717] px-5 py-12 text-center text-white md:py-16">
        <p className="mb-4 text-sm font-semibold tracking-widest text-red-400 uppercase">Librería Pangea · La Paz</p>
        <h1 className="text-4xl leading-tight text-balance sm:text-5xl">Mucho más que una librería</h1>
        <p className="mt-4 text-lg text-balance text-neutral-200">
          Un espacio para descubrir, aprender y conectar.
        </p>
      </div>

      <Story id="quienes-somos" title="Quiénes somos" icon={FiBookOpen} photo={shelves}
        alt="Estantes de libros en el interior de Librería Pangea">
        <p>
          En Librería Pangea acompañamos a la comunidad estudiantil de La Paz. Nos especializamos en libros,
          solucionarios y separatas de matemáticas, ciencias e ingeniería.
        </p>
        <p>
          También encontrarás material de escritorio y un catálogo general para elegir tu próxima lectura,
          desde una novela hasta un libro de historia.
        </p>
        <Link to="/catalogo" className="inline-flex min-h-11 items-center gap-2 font-semibold text-red-700 hover:underline">
          Explorar catálogo <FiArrowRight aria-hidden="true" />
        </Link>
      </Story>

      <Story id="espacio-de-estudio" title="Espacio de estudio" icon={FiWifi} photo={study}
        alt="Mesas y sillas del espacio de estudio de Pangea" position="object-[center_65%]" reverse>
        <p>
          Si necesitas un lugar para leer entre clases, preparar un examen o terminar un trabajo académico,
          puedes usar las mesas de estudio de la librería.
        </p>
        <p>El espacio cuenta con conexión Wi-Fi para consultar tus apuntes y materiales en línea.</p>
      </Story>

      <Story id="envios" title="Envíos locales y nacionales" icon={FiTruck} photo={books}
        alt="Libros de distintas especialidades en exhibición en Pangea">
        <p>Hacemos entregas locales en La Paz y enviamos libros a toda Bolivia.</p>
        <p>
          Para consultar por un envío, cuéntanos qué libro buscas y en qué ciudad quieres recibirlo.
          Si conoces el autor o la edición, incluye esos datos para ayudarnos a identificarlo.
        </p>
        <Link to="#visitanos" className="inline-flex min-h-11 items-center gap-2 font-semibold text-red-700 hover:underline">
          Ver opciones de contacto <FiArrowRight aria-hidden="true" />
        </Link>
      </Story>

      <Story id="visitanos" title="Visítanos" icon={FiMapPin} photo={entrance}
        alt="Entrada de Librería Pangea en La Paz" position="object-top" reverse>
        <p>Te esperamos en nuestra librería en La Paz.</p>
        <Address />
        <ContactLinks />
      </Story>
    </>
  );
}
