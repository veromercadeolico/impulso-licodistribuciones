import { Uniforme } from "@/components/ui";
import { fechaLarga, horario } from "@/lib/formato";
import { porTurno, sumarProductos, type FilaPorSolicitar, type ProductoPorSolicitar } from "@/lib/porSolicitar";

/** Turnos que se ven de una vez; los demás se abren con un toque para no alargar la pantalla del celular. */
const A_LA_VISTA = 2;

function Producto({ p }: { p: ProductoPorSolicitar }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="w-10 shrink-0 text-right text-2xl leading-none font-bold tabular-nums">{p.cantidad}</span>
      <span className="min-w-0 flex-1 text-sm">
        <strong className="block">{p.unidad}{p.obsequio && <span className="font-normal text-marca-fuerte"> · para regalar</span>}</strong>
        <span className="text-suave">{p.marca}</span>
      </span>
      <Uniforme codigo={p.uniforme} />
    </li>
  );
}

function Turnos({ turnos }: { turnos: ReturnType<typeof porTurno> }) {
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2">
      {turnos.map((t) => (
        <li key={t.id} className="rounded-lg border border-linea bg-white px-4 pt-3 pb-1">
          <p className="text-xs font-bold tracking-wide text-marca-fuerte uppercase">{fechaLarga(t.inicio)}</p>
          <p className="font-semibold">{t.lugar}</p>
          <p className="text-sm text-suave">{t.municipio} · {horario(t.inicio, t.fin)}</p>
          <ul className="mt-2 divide-y divide-linea border-t border-linea">{t.productos.map((p) => <Producto key={p.clave} p={p} />)}</ul>
        </li>
      ))}
    </ul>
  );
}

/** Lo que la impulsadora debe solicitar para sus próximos turnos: marca y cantidad, turno por turno y en total. */
export function DegustacionPorSolicitar({ filas }: { filas: FilaPorSolicitar[] }) {
  const turnos = porTurno(filas);
  if (!turnos.length) return null;
  const otros = turnos.slice(A_LA_VISTA);
  return (
    <section className="mb-8 tarjeta" aria-label="Degustación por solicitar">
      <h2 className="titulo text-lg">Degustación por solicitar</h2>
      <p className="mt-1 text-sm text-suave">Esto es lo que debes solicitar para tus próximos turnos.</p>
      <Turnos turnos={turnos.slice(0, A_LA_VISTA)} />
      {otros.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer py-2 text-sm font-semibold">
            {otros.length === 1 ? "Ver 1 turno más" : `Ver ${otros.length} turnos más`}
          </summary>
          <Turnos turnos={otros} />
        </details>
      )}
      {turnos.length > 1 && (
        <div className="mt-4 rounded-lg border border-marca bg-white px-4 pt-3 pb-1">
          <p className="font-semibold">Total de tus {turnos.length} próximos turnos</p>
          <ul className="mt-2 divide-y divide-linea border-t border-linea">{sumarProductos(filas).map((p) => <Producto key={p.clave} p={p} />)}</ul>
        </div>
      )}
    </section>
  );
}
