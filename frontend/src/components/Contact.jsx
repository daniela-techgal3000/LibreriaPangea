import { FaInstagram, FaWhatsapp } from 'react-icons/fa';
import { FiMapPin, FiPhone } from 'react-icons/fi';
import { street, landmark, city, phone, telephone, instagram, whatsapp, maps } from '../../../storefront.mjs';

const contacts = [
  { label: 'Google Maps', icon: FiMapPin, href: maps },
  { label: 'WhatsApp', icon: FaWhatsapp, href: whatsapp },
  { label: phone, icon: FiPhone, href: telephone },
  { label: 'Instagram', icon: FaInstagram, href: instagram },
];

export function Address() {
  return (
    <address className="leading-relaxed not-italic">
      {street}<br />
      {landmark}<br />
      {city}
    </address>
  );
}

export function ContactLinks({ footer = false }) {
  return (
    <div className={footer ? 'flex flex-col items-start' : 'grid gap-3 min-[420px]:grid-cols-2 md:grid-cols-1 lg:grid-cols-2'}>
      {contacts.map(({ label, icon: Icon, href }) => (
        <a key={href} href={href}
          className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold ${footer
            ? 'hover:underline'
            : 'justify-center rounded-lg border border-neutral-300 bg-white px-3 py-3 first:border-red-700 first:bg-red-700 first:text-white hover:border-black hover:bg-black hover:text-white'}`}>
          <Icon aria-hidden="true" className={`size-5 shrink-0 ${footer ? 'text-pangea-red' : ''}`} />
          {label}
        </a>
      ))}
    </div>
  );
}
