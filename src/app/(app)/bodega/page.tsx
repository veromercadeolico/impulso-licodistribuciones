import { Avisos, Encabezado, Vacio } from "@/components/ui";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ahoraBogota, fechaLarga, hoyBogota, horario, sumarDias } from "@/lib/formato";
import { asignarTurnoBodega, cancelarTurnoBodega } from "./acciones";

type Params = Promise<{ ok?: string; error?: string }>;

/** Turnos de apoyo en bodega: el jefe de bodega escoge las impulsadoras y les asigna el turno. Trade Marketing también lo ve. */
export default async function BodegaPage({ searchParams }: { searchParams: Params }) {
  const usuario = await exigirRol("jefe_bodega", "trade");
  const sp = await searchParams;
  const ahora = ahoraBogota();
  const [impulsadoras, turnos] = await Promise.all([
    sql`SELECT id, nombre, municipio FROM usuarios WHERE rol = 'impulsadora' AND activo ORDER BY nombre`,
    sql`SELECT b.id, b.inicio::text, b.fin::text, b.tarea, u.nombre, a.nombre AS asignado_por,
        EXISTS (SELECT 1 FROM turnos_area ta WHERE ta.impulsadora_id = b.impulsadora_id AND ta.area = 'bodega'
          AND ta.entrada_en::date = b.inicio::date) AS llego
      FROM turnos_bodega b JOIN usuarios u ON u.id = b.impulsadora_id JOIN usuarios a ON a.id = b.asignado_por
      WHERE NOT b.cancelado AND b.inicio >= ${sumarDias(hoyBogota(), -14)}::date
      ORDER BY b.inicio, u.nombre`,
  ]);
  const proximos = turnos.filter((t) => t.fin > ahora);
  const anteriores = turnos.filter((t) => t.fin <= ahora).reverse();
  const porDia = new Map<string, typeof proximos>();
  for (const t of proximos) porDia.set(t.inicio.slice(0, 10), [...(porDia.get(t.inicio.slice(0, 10)) ?? []), t]);

  return (
    <>
      <Encabezado
        titulo="Turnos de bodega"
        detalle={usuario.rol === "jefe_bodega"
          ? "Escoge las impulsadoras que te apoyan en bodega y asígnales el turno. Les llega el aviso de una vez."
          : "Turnos de apoyo en bodega que asigna el jefe de bodega. Tenlos en cuenta al programar."}
      />
      <Avisos ok={sp.ok} error={sp.error} />

      <section className="tarjeta mb-10">
        <h2 className="titulo text-lg">Asignar turno</h2>
        <form action={asignarTurnoBodega} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="fecha" className="etiqueta">Fecha</label>
              <input id="fecha" name="fecha" type="date" min={hoyBogota()} defaultValue={hoyBogota()} className="campo" required />
            </div>
            <div>
              <label htmlFor="inicio" className="etiqueta">Hora de inicio</label>
              <input id="inicio" name="inicio" type="time" defaultValue="08:00" className="campo" required />
            </div>
            <div>
              <label htmlFor="fin" className="etiqueta">Hora de salida</label>
              <input id="fin" name="fin" type="time" defaultValue="12:00" className="campo" required />
            </div>
          </div>
          <div>
            <label htmlFor="tarea" className="etiqueta">Tarea</label>
            <input id="tarea" name="tarea" defaultValue="Estampillar" maxLength={200} className="campo" required />
          </div>
          <fieldset>
            <legend className="etiqueta">Impulsadoras</legend>
            <p className="mb-2 text-xs text-suave">Si alguna ya tiene turno de impulso o de bodega a esa hora, la app te avisa y no asigna el turno.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {impulsadoras.map((i) => (
                <label key={i.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-linea bg-white px-3 py-2 has-[:checked]:border-marca has-[:checked]:bg-marca-claro">
                  <input type="checkbox" name="impulsadora" value={i.id} className="size-5 accent-marca" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{i.nombre}</span>
                    {i.municipio && <span className="block text-xs text-suave">{i.municipio}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="boton w-full sm:w-auto">Asignar turno</button>
        </form>
      </section>

      <h2 className="mb-4 titulo text-lg">Próximos turnos de bodega</h2>
      {proximos.length === 0 && <Vacio>No hay turnos de bodega asignados.</Vacio>}
      <div className="space-y-6">
        {[...porDia].map(([dia, lista]) => (
          <section key={dia}>
            <h3 className="mb-2 font-semibold">{fechaLarga(dia)}</h3>
            <ul className="divide-y divide-linea rounded-lg border border-linea bg-white">
              {lista.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0">
                    <strong>{t.nombre}</strong> · {horario(t.inicio, t.fin)} · {t.tarea}
                    <span className="block text-xs text-suave">Asignado por {t.asignado_por}{t.llego ? " · ya registró su llegada" : ""}</span>
                  </span>
                  <form action={cancelarTurnoBodega}>
                    <input type="hidden" name="id" value={t.id} />
                    <button className="min-h-10 cursor-pointer text-sm font-semibold text-error underline underline-offset-2">Cancelar</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {anteriores.length > 0 && (
        <>
          <h2 className="mt-12 mb-4 titulo text-lg">Últimas dos semanas</h2>
          <ul className="divide-y divide-linea rounded-lg border border-linea bg-white">
            {anteriores.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span><strong>{t.nombre}</strong> · {fechaLarga(t.inicio)} · {horario(t.inicio, t.fin)} · {t.tarea}</span>
                <span className={t.llego ? "text-ok" : "text-error"}>{t.llego ? "Registró su llegada" : "Sin registro de llegada"}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
