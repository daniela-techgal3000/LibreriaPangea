import { useNavigate } from 'react-router';
import { useSyncExternalStore } from 'react';
import videoBg from '/videos/libreria-pangea.mp4';

const bookshelf = 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?q=80&w=1600';
const desktopBackground = `linear-gradient(to right, rgba(0,0,0,0.85), rgba(0,0,0,0.3)), url('${bookshelf}')`;
const desktopQuery = window.matchMedia('(min-width: 48rem)');

function subscribe(update) {
  desktopQuery.addEventListener('change', update);
  return () => desktopQuery.removeEventListener('change', update);
}

export default function HeroSection() {
  const navigate = useNavigate();
  const desktop = useSyncExternalStore(subscribe, () => desktopQuery.matches);

  return (
    <section
      className="w-full max-md:flex max-md:flex-auto max-md:flex-col bg-[#171717] bg-cover bg-center text-white md:bg-[image:var(--hero-background)] md:py-24"
      style={{ '--hero-background': desktopBackground }}
    >
      {!desktop && (
        <img src={bookshelf} alt="Estantes de libros"
          className="block aspect-video w-full shrink-0 object-cover" />
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-auto flex-col px-5 py-6 md:grid md:grid-cols-12 md:items-center md:gap-8 md:px-12 md:py-0">
        <div className="flex min-w-0 flex-col items-start gap-2 max-md:flex-auto max-md:justify-evenly md:col-span-7 md:gap-4">
          <div className="flex flex-col gap-2 md:contents">
            <span className="text-[13px] font-medium tracking-widest text-gray-300 uppercase md:text-base">
              BIENVENID@ A LA
            </span>
            <h1 className="text-2xl leading-tight text-pangea-red uppercase md:text-[clamp(1.75rem,6vw,3.75rem)] md:tracking-widest">
              LIBRERÍA PANGEA
            </h1>
          </div>
          <p className="text-lg font-bold text-white md:text-2xl">
            Libros que conectan mundos.
          </p>
          <p className="text-[15px] leading-[1.7] font-normal text-gray-300 md:max-w-xl md:text-lg">
            {desktop
              ? 'Descubre nuestro catálogo completo, servicios académicos, atención personalizada y nuestra librería en La Paz. Aquí siempre encontrarás un nuevo espacio literario por explorar junto a nosotros.'
              : 'Descubre nuestro catálogo completo, servicios académicos y atención personalizada.'}
          </p>

          <div className="flex w-full flex-col gap-3 pt-4 md:flex-row md:flex-wrap md:gap-4">
            <button onClick={() => navigate('/catalogo')} className="min-h-[46px] cursor-pointer rounded-lg bg-pangea-red px-4 py-3 text-sm text-white transition-colors hover:bg-red-700 md:rounded md:px-8 md:text-base">
              EXPLORAR CATÁLOGO
            </button>
            <button onClick={() => navigate('/conocenos')} className="min-h-[46px] cursor-pointer rounded-lg border border-white px-4 py-3 text-sm text-white transition-colors hover:bg-white hover:text-black md:rounded md:px-8 md:text-base">
              CONÓCENOS
            </button>
          </div>
        </div>

        {desktop && (
          <div className="hidden min-w-0 md:col-span-5 md:flex md:justify-end">
            <div className="aspect-[5/9] w-full max-w-[300px] overflow-hidden rounded-2xl border-2 border-black bg-black shadow-2xl">
              <video src={videoBg} className="h-full w-full object-contain" autoPlay loop muted playsInline />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
