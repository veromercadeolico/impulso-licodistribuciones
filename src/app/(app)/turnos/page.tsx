import Link from "next/link";
import { Encabezado, EtiquetaPortada, Portada, Vacio } from "@/components/ui";
import { Icono } from "@/components/iconos";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { DegustacionPorSolicitar } from "@/components/DegustacionPorSolicitar";
import { RegistroArea } from "@/components/RegistroArea";
import { minutosEntre } from "@/lib/consolidado";
import { ahoraBogota, AREAS_TURNO, duracion, fechaCorta, fechaLarga, hora, horario, numero, sumarDias } from "@/lib/formato";
import { AUXILIO_TRANSPORTE_TURNO, quincenaDe, turnosPorDia, VALOR_TURNO, VALOR_TURNO_TOTAL } from "@/lib/quincena";
import type { FilaPorSolicitar } from "@/lib/porSolicitar";
import { DIAS_ALERTA_REPORTE } from "@/lib/reglas";

function Paso({ hecho, texto }: { hecho: boolean; texto: string }) {
  return (
    <span className={`flex items-center gap-1 text-xs font-medium ${hecho ? "text-ok" : "text-suave"}`}>
      {hecho ? <Icono nombre="check" className="size-3.5" /> : <span aria-hidden className="size-1.5 rounded-full bg-borde" />}
      {texto}
    </span>
  );
}

export default async function TurnosPage() {
  const usuario = await exigirRol("impulsadora");
  const turnos = await sql`SELECT t.id, t.inicio::text, t.fin::text, t.uniforme, t.servicio, m.nombre AS marca, p.nombre AS lugar, p.municipio,
      EXISTS (SELECT 1 FROM asistencias a WHERE a.turno_id = t.id AND a.tipo = 'entrada') AS entrada,
      EXISTS (SELECT 1 FROM asistencias a WHERE a.turno_id = t.id AND a.tipo = 'salida') AS salida,
      EXISTS (SELECT 1 FROM reportes_venta r WHERE r.turno_id = t.id) AS ventas
    FROM turnos t JOIN puntos p ON p.id = t.punto_id JOIN marcas m ON m.codigo = t.marca
    WHERE t.impulsadora_id = ${usuario.id} AND t.publicado AND NOT t.cancelado
    ORDER BY t.inicio DESC LIMIT 40`;
  // Turnos en Bodega, Oficina o Mercadeo: no se programan; la persona registra entrada y salida.
  const turnosArea = await sql`SELECT id, area, entrada_en::text AS entrada, salida_en::text AS salida
    FROM turnos_area WHERE impulsadora_id = ${usuario.id} ORDER BY entrada_en DESC LIMIT 20`;
  // Turnos de apoyo en bodega que asignó el jefe de bodega (la llegada se registra igual, en "Bodega").
  const bodega = await sql`SELECT b.inicio::text, b.fin::text, b.tarea, a.nombre AS asignado_por FROM turnos_bodega b
    JOIN usuarios a ON a.id = b.asignado_por
    WHERE b.impulsadora_id = ${usuario.id} AND NOT b.cancelado AND b.fin > ${ahoraBogota()}::timestamp ORDER BY b.inicio`;
  // Degustación y obsequios de los turnos publicados que aún no terminan: lo que debe solicitar.
  const porSolicitar = await sql`SELECT t.id AS turno_id, t.inicio::text, t.fin::text, p.nombre AS lugar, p.municipio,
      d.marca, m.nombre AS marca_nombre, m.uniforme, d.presentacion, d.asignado, d.tipo
    FROM turnos t JOIN puntos p ON p.id = t.punto_id JOIN degustacion d ON d.turno_id = t.id JOIN marcas m ON m.codigo = d.marca
    WHERE t.impulsadora_id = ${usuario.id} AND t.publicado AND NOT t.cancelado AND d.asignado > 0 AND t.fin > ${ahoraBogota()}::timestamp
    ORDER BY t.inicio`;
  // Consolidado de la quincena: solo turnos trabajados (con salida registrada), con las reglas de la nómina.
  const q = quincenaDe(ahoraBogota());
  const [impulsoQ, areasQ] = await Promise.all([
    sql`SELECT t.inicio::text, t.fin::text FROM turnos t
      WHERE t.impulsadora_id = ${usuario.id} AND t.publicado AND NOT t.cancelado
        AND t.inicio::date BETWEEN ${q.desde}::date AND ${q.hasta}::date
        AND EXISTS (SELECT 1 FROM asistencias a WHERE a.turno_id = t.id AND a.tipo = 'salida')`,
    sql`SELECT entrada_en::text AS entrada, salida_en::text AS salida FROM turnos_area
      WHERE impulsadora_id = ${usuario.id} AND salida_en IS NOT NULL AND entrada_en::date BETWEEN ${q.desde}::date AND ${q.hasta}::date`,
  ]);
  const diasQ = turnosPorDia(impulsoQ as { inicio: string; fin: string }[], areasQ as { entrada: string; salida: string }[]);
  const turnosQ = Math.round(diasQ.reduce((n, d) => n + d.turnos, 0) * 10) / 10;
  const abierto = turnosArea.find((a) => !a.salida);
  const cerrados = turnosArea.filter((a) => a.salida);
  const ahora = ahoraBogota();
  const proximos = turnos.filter((t) => !t.ventas && t.fin.slice(0, 10) >= ahora.slice(0, 10)).reverse();
  const anteriores = turnos.filter((t) => !proximos.includes(t));
  const desde = sumarDias(ahora, -DIAS_ALERTA_REPORTE);
  // El bartender no envía reporte de ventas: sus turnos no generan alerta.
  const sinReporte = turnos.filter((t) => t.servicio !== "bartender" && !t.ventas && t.fin.slice(0, 16) <= ahora && t.fin.slice(0, 10) >= desde).reverse();
  // Turno de impulso programado para hoy (no bartender) que aún no tiene reporte: el botón Impulso lleva a él.
  const impulsoHoy = [...turnos].reverse().find((t) => t.servicio !== "bartender" && !t.ventas && t.inicio.slice(0, 10) === ahora.slice(0, 10));

  const Ficha = ({ t }: { t: (typeof turnos)[number] }) => (
    <li>
      <Link href={`/turnos/${t.id}`} className="group block">
        <Portada uniforme={t.uniforme} marca={t.marca} className="aspect-[4/3] transition-transform duration-300 group-hover:scale-[1.015]">
          <EtiquetaPortada>{fechaLarga(t.inicio)}</EtiquetaPortada>
        </Portada>
        <h3 className="mt-3 truncate font-semibold">{t.lugar}</h3>
        <p className="text-sm text-suave">{t.municipio} · {horario(t.inicio, t.fin)}</p>
        {t.servicio === "bartender" ? (
          <p className="mt-2 text-xs font-semibold text-marca-fuerte">Bartender · no requiere registro ni reporte</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            <Paso hecho={t.entrada} texto="Entrada" />
            <Paso hecho={t.salida} texto="Salida" />
            <Paso hecho={t.ventas} texto="Ventas" />
          </div>
        )}
      </Link>
    </li>
  );
  const rejilla = "grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <>
      <Encabezado titulo={`Hola, ${usuario.nombre.split(" ")[0]}`} detalle="Estos son tus turnos de impulso." />
      {/* El registro va de primero: es lo que buscan al llegar al punto. */}
      <section className="mb-8 tarjeta">
        {abierto ? (
          <>
            <p className="text-xs font-bold tracking-wide text-suave uppercase">Turno en curso</p>
            <h2 className="titulo mt-1 text-lg">{AREAS_TURNO[abierto.area]}</h2>
            <p className="mb-3 text-sm text-suave">
              Entrada registrada a las <strong className="text-tinta">{hora(abierto.entrada)}</strong> del {fechaCorta(abierto.entrada)}. Al terminar, registra tu salida.
            </p>
            <RegistroArea tipo="salida" turnoAreaId={abierto.id} />
          </>
        ) : (
          <details>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span>
                <span className="block font-semibold">¿Dónde trabajas hoy?</span>
                <span className="block text-sm text-suave">Impulso, Bodega, Oficina o Mercadeo. Los turnos de Bodega, Oficina y Mercadeo se registran aquí, sin reporte de ventas.</span>
              </span>
              <span className="boton-sec shrink-0">Registrar</span>
            </summary>
            <div className="mt-4 border-t border-linea pt-4">
              <RegistroArea tipo="entrada" turnoImpulsoHoy={impulsoHoy ? { id: impulsoHoy.id, lugar: impulsoHoy.lugar, horario: horario(impulsoHoy.inicio, impulsoHoy.fin) } : null} />
            </div>
          </details>
        )}
      </section>
      <section className="mb-8 tarjeta" aria-label="Tu quincena">
        <p className="text-xs font-bold tracking-wide text-suave uppercase">Tu quincena · {q.nombre} ({q.dias})</p>
        <div className="mt-2 flex flex-wrap items-end gap-x-10 gap-y-3">
          <p>
            <span className="block text-4xl font-bold">{numero(turnosQ, turnosQ % 1 ? 1 : 0)}</span>
            <span className="text-sm text-suave">{turnosQ === 1 ? "turno trabajado" : "turnos trabajados"}</span>
          </p>
          <p>
            <span className="block text-4xl font-bold text-marca-fuerte">${numero(turnosQ * VALOR_TURNO_TOTAL)}</span>
            <span className="text-sm text-suave">equivalen a</span>
          </p>
        </div>
        <p className="mt-3 text-xs text-suave">
          Cada turno: ${numero(VALOR_TURNO)} + ${numero(AUXILIO_TRANSPORTE_TURNO)} de auxilio de transporte = ${numero(VALOR_TURNO_TOTAL)}. Cuentan los turnos con salida registrada; Bodega, Oficina y Mercadeo cuentan 1,2 por día (2 si sales a las 9:00 PM o después). Es un valor de referencia: el pago final lo confirma la nómina.
        </p>
        {diasQ.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold">Ver por día</summary>
            <ul className="mt-2 divide-y divide-linea text-sm">
              {diasQ.map((d) => (
                <li key={d.fecha} className="flex justify-between gap-3 py-1.5">
                  <span>{fechaLarga(d.fecha + " 00:00")}</span>
                  <span className="font-semibold">{numero(d.turnos, d.turnos % 1 ? 1 : 0)} {d.turnos === 1 ? "turno" : "turnos"}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      {sinReporte.length > 0 && (
        <div role="alert" className="mb-8 rounded-xl border border-error bg-error-claro px-4 py-3 text-error">
          <p className="flex items-center gap-2 font-semibold">
            <Icono nombre="campana" className="size-5 shrink-0" />
            {sinReporte.length === 1 ? "Tienes 1 reporte de ventas sin enviar" : `Tienes ${sinReporte.length} reportes de ventas sin enviar`}
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {sinReporte.map((t) => (
              <li key={t.id}>
                <Link href={`/turnos/${t.id}`} className="font-semibold underline underline-offset-2">
                  {t.lugar} · {fechaLarga(t.inicio)}
                </Link>
                {!t.salida && " · primero registra tu salida"}
              </li>
            ))}
          </ul>
        </div>
      )}
      <DegustacionPorSolicitar filas={porSolicitar as FilaPorSolicitar[]} />

      {bodega.length > 0 && (
        <>
          <h2 className="mb-4 titulo text-lg">Turnos de apoyo en bodega</h2>
          <ul className="mb-10 divide-y divide-linea rounded-lg border border-linea bg-white">
            {bodega.map((b, i) => (
              <li key={i} className="px-4 py-3 text-sm">
                <strong>{fechaLarga(b.inicio)}</strong> · {horario(b.inicio, b.fin)} · {b.tarea}
                <span className="block text-xs text-suave">Asignado por {b.asignado_por}. Al llegar, registra tu entrada en &quot;¿Dónde trabajas hoy?&quot; → Bodega.</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mb-4 titulo text-lg">Próximos turnos</h2>
      {proximos.length === 0 && <Vacio>No tienes turnos pendientes.</Vacio>}
      <ul className={rejilla}>{proximos.map((t) => <Ficha key={t.id} t={t} />)}</ul>
      {anteriores.length > 0 && (
        <>
          <h2 className="mt-12 mb-4 titulo text-lg">Turnos anteriores</h2>
          <ul className={rejilla}>{anteriores.map((t) => <Ficha key={t.id} t={t} />)}</ul>
        </>
      )}
      {cerrados.length > 0 && (
        <>
          <h2 className="mt-12 mb-4 titulo text-lg">Turnos en Bodega, Oficina y Mercadeo</h2>
          <ul className="divide-y divide-linea rounded-lg border border-linea bg-white">
            {cerrados.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span><strong>{AREAS_TURNO[a.area]}</strong> · {fechaLarga(a.entrada)}</span>
                <span className="text-suave">{hora(a.entrada)} a {hora(a.salida)} · {duracion(minutosEntre(a.entrada, a.salida))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
