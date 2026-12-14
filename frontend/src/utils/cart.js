const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function cartKey(user) {
  if (!user) return 'pangea.cart.v1.guest';
  return positiveInteger(user.id) ? 'pangea.cart.v1.account.' + user.id : null;
}

export function stockLimit(book) {
  if (!book?.available) return 0;
  const stock = book.stock ?? book.inventory?.quantity;
  return Number.isSafeInteger(stock) ? Math.max(0, stock) : Number.MAX_SAFE_INTEGER;
}

export function priceInCents(price) {
  if (typeof price !== 'number' && typeof price !== 'string') return null;
  const parts = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(price));
  if (!parts) return null;
  return BigInt(parts[1]) * 100n + BigInt((parts[2] ?? '').padEnd(2, '0'));
}

const whole = new Intl.NumberFormat('es-BO');
export function money(cents) {
  if (cents === null) return 'Por confirmar';
  return `Bs ${whole.format(cents / 100n)},${String(cents % 100n).padStart(2, '0')}`;
}

export function cartSummary(items, books) {
  const catalogue = new Map(books.map(book => [book.id, book]));
  const lines = items.map(({ id, quantity }) => {
    const book = catalogue.get(id);
    const unit = priceInCents(book?.price);
    const subtotal = unit === null ? null : unit * BigInt(quantity);
    return { id, book, quantity, unit, subtotal, limit: stockLimit(book) };
  });
  const total = lines.some(line => line.subtotal === null)
    ? null : lines.reduce((sum, line) => sum + line.subtotal, 0n);
  const canCheckout = lines.length > 0 && total !== null && lines.every(line => line.quantity <= line.limit);
  return { lines, total, canCheckout };
}

function readItems(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key));
    if (!Array.isArray(saved)) return [];
    const seen = new Set();
    let count = 0;
    const items = [];
    for (const entry of saved) {
      const { id, quantity } = entry ?? {};
      if (!positiveInteger(id) || !positiveInteger(quantity) || seen.has(id) ||
          !Number.isSafeInteger(count + quantity)) continue;
      count += quantity;
      seen.add(id);
      items.push({ id, quantity });
    }
    return items;
  } catch {
    return [];
  }
}

// Each account owns a separate snapshot. Switching accounts never writes the previous snapshot.
export function createCartStore(key) {
  let items = key ? readItems(key) : [];
  const listeners = new Set();

  function save(next) {
    items = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // Private browsing and storage quotas can leave only the in-memory cart available.
    }
    listeners.forEach(notify => notify());
  }

  return {
    snapshot: () => items,
    subscribe(notify) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    add(book) {
      if (!key || !positiveInteger(book?.id)) return false;
      const current = items.find(item => item.id === book.id);
      if ((current?.quantity ?? 0) >= stockLimit(book) ||
          !Number.isSafeInteger(items.reduce((sum, item) => sum + item.quantity, 1))) return false;
      save(current
        ? items.map(item => item === current ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, { id: book.id, quantity: 1 }]);
      return true;
    },
    decrease(id) {
      if (!items.some(item => item.id === id && item.quantity > 1)) return;
      save(items.map(item => item.id === id ? { ...item, quantity: item.quantity - 1 } : item));
    },
    remove(id) {
      if (items.some(item => item.id === id)) save(items.filter(item => item.id !== id));
    },
  };
}
