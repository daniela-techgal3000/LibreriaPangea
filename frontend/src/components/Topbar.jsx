import { useMatch } from 'react-router';
import pangeaLogo2 from '../assets/pangea-logo2.png';

const Topbar = () => {
  const home = useMatch('/');
  return (
    <header className={`flex ${home ? 'min-h-[72px] py-2 md:min-h-28 md:py-3' : 'min-h-24 py-3 sm:min-h-28'} w-full flex-col items-center justify-center border-b border-gray-400 bg-pangea-red px-4 text-center text-black`}>
      <h1 className="flex items-center gap-[2vw] text-[clamp(1.25rem,5.7vw,3rem)] leading-none tracking-wide uppercase sm:gap-3 sm:tracking-wider">
        Librería
        <img src={pangeaLogo2} alt="" width="625" height="399"
          className="h-auto w-[13vw] max-w-[4.7rem] shrink-0" />
        Pangea
      </h1>
      <span className="mt-2 text-[0.65rem] font-medium tracking-[0.18em] text-black/80 uppercase sm:text-xs sm:tracking-[0.25em]">
        Libros que conectan mundos
      </span>
    </header>
  );
};

export default Topbar;
