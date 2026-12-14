import useReportDownload from '../services/useReportDownload';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { FiBook, FiBox, FiAlertCircle, FiDollarSign } from 'react-icons/fi';
import {
  BarChart, Bar, CartesianGrid, LabelList, PieChart, Pie,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import api from '../services/api';

const red = 'var(--color-pangea-red)';
const black = '#19191c';
const panel = 'min-w-0 rounded-xl border border-gray-200 bg-white p-4 sm:p-5 shadow-sm';
const numbers = new Intl.NumberFormat('es-BO');

function bolivianos(cents) {
  const amount = BigInt(cents);
  const absolute = amount < 0n ? -amount : amount;
  return `Bs ${amount < 0n ? '-' : ''}${numbers.format(absolute / 100n)},${String(absolute % 100n).padStart(2, '0')}`;
}

const narrowScreen = window.matchMedia('(max-width: 639px)');
function subscribeToWidth(update) {
  narrowScreen.addEventListener('change', update);
  return () => narrowScreen.removeEventListener('change', update);
}

// Put the text above each bar when the fixed axis would crowd the plot.
function CompactBars({ categories, metric, color, label }) {
  const max = categories.reduce((largest, row) => Math.max(largest, row[metric]), 1);
  return (
    <ul aria-label={label} className="space-y-4 pr-1">
      {categories.map(row => (
        <li key={row.id ?? 'uncategorized'}>
          <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-sm wrap-anywhere">
            <span>{row.name}</span>
            <strong>{numbers.format(row[metric])}</strong>
          </div>
          <div className="h-3 rounded-sm bg-gray-100">
            <div className="h-full rounded-sm" style={{ backgroundColor: color, width: 100 * row[metric] / max + '%' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CategoryChart({ categories, title, metric, color }) {
  const narrow = useSyncExternalStore(subscribeToWidth, () => narrowScreen.matches);
  const compact = narrow || categories.some(row =>
    row.name.split(/\s+/).some(word => word.length > 13) || row.name.length > 32 ||
    numbers.format(row[metric]).length > 5);
  const label = metric === 'titles' ? 'Títulos' : 'Unidades';
  return (
    <section className={panel}>
      <h2 className="mb-4 text-xl">{title}</h2>
      <div className="max-h-[30rem] overflow-y-auto">
        {compact ? (
          <CompactBars categories={categories} metric={metric} color={color} label={label} />
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(180, categories.length * 48 + 32)}>
            <BarChart data={categories} layout="vertical" margin={{ right: 56, left: 0 }}>
              <CartesianGrid horizontal={false} stroke="#e5e7eb" strokeDasharray="3 4" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} axisLine={false} />
              <YAxis type="category" dataKey="name" width={128} interval={0}
                tick={{ fontSize: 13, fill: black }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: '#f3f4f6' }} formatter={value => numbers.format(value)} />
              <Bar dataKey={metric} name={label} fill={color} maxBarSize={20} radius={[0, 4, 4, 0]}>
                <LabelList dataKey={metric} position="right" fill={black} fontSize={13}
                  formatter={value => numbers.format(value)} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

function Availability({ data }) {
  const slices = [
    { name: 'Disponibles', value: data.available, fill: black },
    { name: 'Agotados', value: data.outOfStock, fill: red },
  ];
  return (
    <section className={panel}>
      <h2 className="text-xl">Disponibles vs. agotados</h2>
      <div className="relative">
        <ResponsiveContainer width="100%" height={190}>
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="94%" />
            <Tooltip formatter={value => numbers.format(value)} wrapperStyle={{ zIndex: 1 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <strong className="text-2xl">{numbers.format(data.titles)}</strong>
          <span className="text-sm text-gray-600">Títulos</span>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
        {slices.map(slice => (
          <li key={slice.name} className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ backgroundColor: slice.fill }} />
            {slice.name} <strong>{numbers.format(slice.value)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Inventory({ data }) {
  const cards = [
    ['Títulos activos', numbers.format(data.titles), FiBook],
    ['Unidades en stock', numbers.format(data.units), FiBox],
    ['Títulos agotados', numbers.format(data.outOfStock), FiAlertCircle],
    ['Valor del inventario', bolivianos(data.valueCents), FiDollarSign],
  ];
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-3">
        <dl className="grid min-w-0 gap-4 sm:grid-cols-2 lg:col-span-2">
          {cards.map(([title, value, Icon]) => (
            <div key={title} className={panel}>
              <dt className="flex items-center justify-between gap-2 text-gray-600">
                {title}
                <Icon aria-hidden="true" className="size-9 rounded-lg bg-red-50 p-2 text-red-700" />
              </dt>
              <dd className="mt-3 text-2xl sm:text-3xl lg:text-2xl xl:text-3xl tabular-nums wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        {data.titles > 0 ? <Availability data={data} /> : (
          <p className={panel}>No hay libros activos para mostrar.</p>
        )}
      </div>
      {data.categories.length > 0 && (
        <>
          <p className="my-5 text-sm text-gray-600">
            Cada libro cuenta en todas sus categorías. Por eso, la suma por categoría puede superar el total general.
          </p>
          <div className="grid gap-5 lg:grid-cols-2">
            <CategoryChart categories={data.categories} title="Libros por categoría" metric="titles" color={red} />
            <CategoryChart categories={data.categories} title="Unidades en stock por categoría" metric="units" color={black} />
          </div>
        </>
      )}
      <p className="mt-6 text-sm text-gray-600">
        Los precios y las cantidades de la carga inicial son datos de demostración.
        El valor excluye los libros sin precio. Los libros sin inventario se cuentan como agotados.
      </p>
    </>
  );
}

export default function Dashboard() {
  const { generatingReport, reportError, downloadReport } = useReportDownload(
    '/reports/statistics', 'estadisticas-libreria-pangea.pdf'
  );

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get('/statistics/inventory', { signal })
      .then(({ data: result }) => {
        if (!result.success || !result.data) throw new Error();
        if (!signal.aborted) setData(result.data);
      })
      .catch(err => {
        if (!signal.aborted) {
          setError(err.response?.data?.message || 'No se pudieron cargar las estadísticas.');
        }
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 text-gray-950 md:px-10">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 className="border-l-4 border-pangea-red pl-3 sm:pl-4 text-2xl sm:text-3xl">
          Estadísticas de inventario
        </h1>
        <button type="button" disabled={generatingReport} onClick={downloadReport}
          className="w-full rounded-lg bg-pangea-red px-5 py-3 font-semibold text-white hover:bg-red-800 disabled:opacity-70 sm:w-auto">
          {generatingReport ? 'Generando PDF…' : 'Descargar estadísticas PDF'}
        </button>
      </div>
      {reportError && <p role="alert" className="mb-5 text-red-800">{reportError}</p>}
      {error ? (
        <div role="alert" className="rounded-xl bg-red-50 p-5 text-red-800">
          <p>{error}</p>
          <button type="button" className="mt-3 rounded-lg bg-red-700 px-5 py-2 text-white hover:bg-red-800"
            onClick={() => { setError(''); setAttempt(n => n + 1); }}>
            Reintentar
          </button>
        </div>
      ) : data ? <Inventory data={data} /> : (
        <p role="status" className={panel}>Cargando estadísticas…</p>
      )}
    </div>
  );
}
