import Link from "next/link";
import { BotonSolicitud, FormularioSolicitud } from "@/components/FormularioSolicitud";
import { Avisos, Encabezado, Tarjeta, Uniforme } from "@/components/ui";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { hoyBogota, MUNICIPIOS, PRESENTACIONES, SERVICIOS } from "@/lib/formato";
import { presentacionesDe } from "@/lib/reglas";
import { crearSolicitud } from "../acciones";

const COLOR_UNIFORME: Record<string, string> = { AA: "amarillo", ESE: "azul", RVC: "rojo" };

export default async function NuevaSolicitudPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const usuario = await exigirRol("vendedor", "trade");
  const { error, ok } = await searchParams;
  const esTrade = usuario.rol === "trade";
  const [canales, marcas, puntos, vendedores] = await Promise.all([
    sql`SELECT codigo, nombre FROM canales ORDER BY orden`,
    sql`SELECT codigo, nombre, uniforme FROM marcas
      ORDER BY array_position(ARRAY['AA','ESE','RVC','CARTA_ORO','JUAN_CRUZ','CHEERS'], codigo), nombre`,
    sql`SELECT DISTINCT nombre FROM puntos ORDER BY nombre`,
    esTrade ? sql`SELECT id, nombre, canal FROM usuarios WHERE rol = 'vendedor' AND activo ORDER BY nombre` : Promise.resolve([]),
  ]);
  // Vendedores agrupados por canal, para que Trade Marketing elija a nombre de quién queda la solicitud.
  const grupos = [...canales.map((c) => ({ nombre: c.nombre, lista: vendedores.filter((v) => v.canal === c.codigo) })),
    { nombre: "Sin canal", lista: vendedores.filter((v) => !canales.some((c) => c.codigo === v.canal)) }].filter((g) => g.lista.length);

  return (
    <div className="mx-auto max-w-xl">
      <Encabezado titulo="Nueva solicitud" detalle="Impulso o bartender. La fecha y hora de envío se guardan automáticamente." />
      <Avisos ok={ok} error={error} />
      <Tarjeta>
        <FormularioSolicitud key={ok ?? "nueva"} accion={crearSolicitud} className="space-y-5">
          <fieldset>
            <legend className="etiqueta">Tipo de servicio</legend>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(SERVICIOS).map(([valor, texto]) => (
                <label
                  key={valor}
                  className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-linea bg-white px-3 text-sm font-semibold has-[:checked]:border-tinta has-[:checked]:bg-tinta has-[:checked]:text-fondo"
                >
                  <input type="radio" name="servicio" value={valor} defaultChecked={valor === "impulso"} className="sr-only" />
                  {texto}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-suave">El bartender no registra entrada, salida ni reporte de ventas.</p>
          </fieldset>
          <fieldset>
            <legend className="etiqueta">Solo si es bartender: ¿va con impulsadora?</legend>
            <div className="grid grid-cols-2 gap-2">
              {[["si", "Sí, con impulsadora"], ["no", "No, solo bartender"]].map(([valor, texto]) => (
                <label
                  key={valor}
                  className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-linea bg-white px-3 text-sm font-semibold has-[:checked]:border-tinta has-[:checked]:bg-tinta has-[:checked]:text-fondo"
                >
                  <input type="radio" name="con_impulso" value={valor} className="sr-only" />
                  {texto}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-suave">Para bartender son obligatorias la hora de inicio y la hora final.</p>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="fecha" className="etiqueta">Fecha de la activación</label>
              <input id="fecha" name="fecha" type="date" min={hoyBogota()} className="campo" required />
            </div>
            <div>
              <label htmlFor="hora" className="etiqueta">Hora de inicio</label>
              <input id="hora" name="hora" type="time" className="campo" required />
            </div>
            <div>
              <label htmlFor="hora_fin" className="etiqueta">Hora final (obligatoria en bartender)</label>
              <input id="hora_fin" name="hora_fin" type="time" className="campo" />
            </div>
            <p className="text-xs text-suave sm:col-span-3">
              Si no pones hora final, el turno dura lo normal: 4 horas (Consumo en la noche: en Armenia de 9:00 PM a 12:30 AM; en los demás municipios de 8:30 PM a 12:00 AM; el domingo, a la hora que pidas. Una hora de la mañana en Consumo se toma como de la noche. Supermercados de 4:00 a 8:00 PM pasa a 3:30 a 7:30 PM). Si pones hora final, el turno queda exactamente en ese horario.
            </p>
          </div>
          <div>
            <label htmlFor="canal" className="etiqueta">Canal</label>
            <select id="canal" name="canal" defaultValue={usuario.canal ?? ""} className="campo" required>
              <option value="" disabled>Selecciona</option>
              {canales.map((c) => (
                <option key={c.codigo} value={c.codigo}>{c.nombre}</option>
              ))}
            </select>
          </div>
          {esTrade && (
            <div>
              <label htmlFor="vendedor" className="etiqueta">Vendedor</label>
              <select id="vendedor" name="vendedor" defaultValue="" className="campo">
                <option value="">Trade Marketing (evento, sin vendedor)</option>
                {grupos.map((g) => (
                  <optgroup key={g.nombre} label={g.nombre}>
                    {g.lista.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                  </optgroup>
                ))}
              </select>
              <p className="mt-1 text-xs text-suave">
                Elige el vendedor dueño del punto: la solicitud queda a su nombre, le llegan los avisos y cuenta en sus informes. Si es un evento de Trade Marketing, déjalo así.
              </p>
            </div>
          )}
          <fieldset className="min-w-0">
            <legend className="etiqueta">Marcas a activar</legend>
            <p className="mb-2 text-xs text-suave">
              Marca una o varias. En cada marca elige cuántas impulsadoras necesitas y, si quieres, la degustación de cada impulsadora.
            </p>
            <div className="grid gap-2 lg:grid-cols-2">
              {marcas.map((m) => (
                <div key={m.codigo} className="min-w-0 rounded-lg border border-linea bg-white px-3 py-2 text-sm has-[:checked]:border-tinta has-[:checked]:bg-gris">
                  <label className="flex min-h-10 min-w-0 cursor-pointer items-center gap-3">
                    <input type="checkbox" name="marca" value={m.codigo} className="size-5 accent-marca" />
                    <span className="min-w-0 flex-1 font-semibold">{m.nombre}</span>
                    <Uniforme codigo={m.uniforme} />
                    <span className="sr-only">uniforme {COLOR_UNIFORME[m.uniforme]}</span>
                  </label>
                  <div className="mt-2 grid grid-cols-[4.5rem_4.5rem_minmax(0,1fr)] gap-2">
                    <label className="min-w-0 text-xs text-suave">
                      Impulsadoras
                      <select name={`cant_${m.codigo}`} defaultValue="1" className="campo mt-0.5 px-2">
                        {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label className="min-w-0 text-xs text-suave">
                      Degustación
                      <input name={`deg_cant_${m.codigo}`} type="number" min={1} max={20} inputMode="numeric" placeholder="Cant." className="campo mt-0.5 px-2" />
                    </label>
                    <label className="min-w-0 text-xs text-suave">
                      Presentación
                      <select name={`deg_pres_${m.codigo}`} defaultValue="" className="campo mt-0.5 px-2">
                        <option value="">Selecciona</option>
                        {presentacionesDe(m.codigo, PRESENTACIONES).map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-1 text-xs text-suave">
              Cada impulsadora es un turno. La degustación es por impulsadora (por ejemplo 2 botellas cada una); si no la llenas, se asigna la de tu canal.
            </p>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="etiqueta">Si marcaste varias marcas</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-linea bg-white px-3 py-2.5 text-sm has-[:checked]:border-tinta has-[:checked]:bg-gris">
                <input type="radio" name="reparto" value="por_marca" defaultChecked className="mt-0.5 size-5 accent-marca" />
                <span><span className="block font-semibold">Una impulsadora por marca</span><span className="text-xs text-suave">Cada marca lleva su propia impulsadora y su uniforme.</span></span>
              </label>
              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-linea bg-white px-3 py-2.5 text-sm has-[:checked]:border-tinta has-[:checked]:bg-gris">
                <input type="radio" name="reparto" value="una" className="mt-0.5 size-5 accent-marca" />
                <span><span className="block font-semibold">Una sola impulsadora para todas las marcas</span><span className="text-xs text-suave">Lleva el uniforme de la marca principal y la degustación de todas las marcas marcadas.</span></span>
              </label>
            </div>
            <label htmlFor="principal" className="mt-3 block text-xs text-suave">Marca principal (uniforme), solo si eliges una sola impulsadora</label>
            <select id="principal" name="principal" defaultValue="" className="campo mt-0.5">
              <option value="">La primera marca que marcaste</option>
              {marcas.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre} · uniforme {m.uniforme}</option>)}
            </select>
            <p className="mt-1 text-xs text-suave">
              Con una sola impulsadora, el número de impulsadoras es el que pongas en la marca principal; la degustación de cada marca es la que escribas en ella (o la de tu canal si la dejas vacía).
            </p>
          </fieldset>
          <div>
            <label htmlFor="lugar" className="etiqueta">Lugar o establecimiento</label>
            <input id="lugar" name="lugar" list="lista-puntos" className="campo" maxLength={120} required />
            <datalist id="lista-puntos">
              {puntos.map((p) => <option key={p.nombre} value={p.nombre} />)}
            </datalist>
          </div>
          <div>
            <label htmlFor="direccion" className="etiqueta">Dirección (opcional)</label>
            <input id="direccion" name="direccion" className="campo" maxLength={160} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="municipio" className="etiqueta">Municipio</label>
              <select id="municipio" name="municipio" defaultValue={usuario.municipio ?? ""} className="campo" required>
                <option value="" disabled>Selecciona</option>
                {MUNICIPIOS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="prioridad" className="etiqueta">Relevancia</label>
              <select id="prioridad" name="prioridad" defaultValue="" className="campo">
                <option value="">Sin definir (por orden de llegada)</option>
                <option value="1">Alta</option>
                <option value="2">Media</option>
                <option value="3">Baja</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="obsequios" className="etiqueta">Producto para regalar (opcional)</label>
            <input id="obsequios" name="obsequios" className="campo" maxLength={300} placeholder="Ejemplo: 24 cuartos de RVC tradicional, 120 shots de Amarillo" />
            <p className="mt-1 text-xs text-suave">Obsequios por compra. No cuentan como degustación. Escribe la cantidad, si son cuartos o shots y la marca; si no pones la marca, se toma Esencial.</p>
          </div>
          <div>
            <label htmlFor="notas" className="etiqueta">Adicionales</label>
            <textarea id="notas" name="notas" rows={3} maxLength={500} className="campo" />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link href={esTrade ? "/programacion" : "/solicitudes"} className="boton-sec">Cancelar</Link>
            {esTrade ? (
              <>
                <BotonSolicitud name="despues" value="otra" className="boton-sec">Enviar y crear otra</BotonSolicitud>
                <BotonSolicitud name="despues" value="programacion">Enviar y ver programación</BotonSolicitud>
              </>
            ) : (
              <BotonSolicitud>Enviar solicitud</BotonSolicitud>
            )}
          </div>
        </FormularioSolicitud>
      </Tarjeta>
    </div>
  );
}
