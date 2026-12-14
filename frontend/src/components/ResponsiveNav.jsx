import { useRef, useState } from 'react';
import { FiMenu, FiX } from 'react-icons/fi';

export default function ResponsiveNav({ brand, admin = false, children }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const id = admin ? 'admin-links' : 'public-links';

  function handleKey(event) {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      toggle.current.focus();
    }
  }

  return (
    <nav aria-label={admin ? 'Administración' : 'Principal'} onKeyDown={handleKey}
      className="relative z-50 w-full bg-black text-white"
      onClick={event => {
        const action = event.target.closest('a, button');
        if (action && action !== toggle.current) {
          setOpen(false);
        }
      }}>
      <div className={`mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 sm:px-6
        ${admin ? 'py-3 xl:gap-x-6 xl:py-4' : 'py-2 md:px-4 lg:gap-x-6 lg:px-12'}`}>
        {brand}
        <button type="button" ref={toggle} aria-expanded={open} aria-controls={id}
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          className={`grid size-11 shrink-0 place-items-center rounded hover:text-pangea-red ${admin ? 'xl:hidden' : 'md:hidden'}`}
          onClick={() => setOpen(value => !value)}>
          {open ? <FiX size={26} /> : <FiMenu size={26} />}
        </button>
        <div id={id} className={`${open ? 'flex' : 'hidden'} w-full min-w-0 flex-col items-start
          wrap-anywhere [&>*]:py-3
          ${admin
            ? 'xl:flex xl:w-auto xl:flex-1 xl:flex-row xl:flex-wrap xl:items-center xl:gap-x-6 xl:[&>*]:py-0'
            : 'md:flex md:w-auto md:flex-1 md:flex-row md:flex-nowrap md:items-center md:justify-end md:gap-x-3 lg:gap-x-6 md:[&>*]:py-0'}`}>
          {children}
        </div>
      </div>
    </nav>
  );
}
