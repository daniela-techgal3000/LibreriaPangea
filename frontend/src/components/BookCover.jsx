import { coverUrl } from '../../../storefront.mjs';
import { useState } from 'react';
import { FiBookOpen } from 'react-icons/fi';

export default function BookCover({ book }) {
  const [failed, setFailed] = useState(false);
  const url = coverUrl(book.isbn);
  if (!failed && url) {
    return (
      <img src={url}
        loading="lazy" referrerPolicy="no-referrer" alt={`Portada de ${book.title}`}
        className="h-full max-w-full object-contain drop-shadow-md"
        onError={() => setFailed(true)} />
    );
  }

  return (
    <div aria-hidden="true" className="flex aspect-[2/3] h-full max-w-full flex-col justify-between rounded-r-sm border-l-4 border-red-700 bg-[#202023] p-3 text-white shadow-md sm:p-4">
      <FiBookOpen className="size-5 text-red-400" />
      <span className="line-clamp-4 text-sm leading-tight font-semibold sm:text-lg">{book.title}</span>
      <span className="border-t border-white/30 pt-2 text-[10px] font-bold tracking-widest">PANGEA</span>
    </div>
  );
}
