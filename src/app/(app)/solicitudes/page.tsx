import Link from "next/link";
import { Icono } from "@/components/iconos";
import { Avisos, Encabezado, EtiquetaPortada, Insignia, Portada, SelectorPeriodo, Vacio } from "@/components/ui";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { DETALLE_APROBADO_TURNO } from "@/lib/flujo";
import { fechaCorta, fechaLarga, hora, horario, PRIORIDADES } from "@/lib/formato";
import { periodoSeleccionado } from "@/lib/periodos";
import { ordenarSolicitudes } from "@/lib/reglas";
import { comentariosDeSemana } from "@/lib/comentarios";
import { comentarSolicitud, retirarSolicitud } from "./acciones";

type Params = Promise<{ p?: string; ok?: string; error?: string; canal?: string; estado?: string }>;

const ESTADOS = [
  { valor: "pendiente", texto: "Pendientes" },
  { valor: "aprobada", texto: "Aprobadas" },
  { valor: "rechazada", texto: "No aprobadas" },
];

function Filtro({ href, activo, children }: { href: string; activo: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activo ? "true" : undefined}
      className={`inline-flex min-h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
        activo ? "border-tinta bg-tinta text-fondo" : "border-arena bg-transparent text-tinta hover:border-tinta"
      }`}
    >
      {children}
    </Link>
  );
}

type DegustacionPedida = { cantidad?: number; presentacion?: string; otras?: { marca: string; cantidad?: number; presentacion?: string }[] } | null;

/** "2 botellas", en minúscula y en plural si hace falta. */
function cantidadTexto(cantidad?: number, presentacion?: string): string {
  if (!cantidad || !presentacion) return "";
  const p = presentacion.toLowerCase();
  return `${cantidad} ${cantidad === 1 ? p : `${p}s`}`;
}

/** Degustación que pidió el vendedor, con la de las otras marcas si es una sola impulsadora para varias. */
function textoDegustacion(d: DegustacionPedida, marca: string, nombres: Map<string, string>): string {
  const principal = cantidadTexto(d?.cantidad, d?.presentacion);
  const otras = (d?.otras ?? [])
    .map((o) => {
      const c = cantidadTexto(o.cantidad, o.presentacion);
      return c ? `${c} de ${nombres.get(o.marca) ?? o.marca}` : "";
    })
    .filter(Boolean);
  if (!principal && !otras.length) return "No la llenaste: se asigna la de tu canal";
  return [principal && `${principal} de ${marca}`, ...otras].filter(Boolean).join(" + ");
}

export default async function SolicitudesPage({ searchParams }: { searchParams: Params }) {
  const usuario = await exigirRol("vendedor", "trade", "director");
  // Trade Marketing y la Gerencia comercial ven las solicitudes de todos los vendedores; cada vendedor solo las suyas.
  const esGerencia = usuario.rol === "director";
  const veTodas = usuario.rol === "trade" || usuario.rol === "admin" || esGerencia;
  const sp = await searchParams;
  const { actual, lista } = await periodoSeleccionado(sp.p);
  const publicado = actual.estado === "publicado";
  const comentarios = veTodas ? await comentariosDeSemana(actual.id) : new Map();

  const [registros, canales, marcas] = await Promise.all([
    sql`SELECT s.id, s.fecha::text, s.hora::text, s.hora_fin::text, s.notas, s.prioridad, s.extemporanea, s.estado, s.vendedor_id, s.canal AS canal_codigo,
      s.creado_en::text AS creado_orden, s.motivo_rechazo, s.servicio, s.obsequios, s.degustacion_pedida,
      (SELECT string_agg(mo.nombre, ' + ') FROM jsonb_to_recordset(COALESCE(s.degustacion_pedida->'otras', '[]'::jsonb)) AS o(marca text)
        JOIN marcas mo ON mo.codigo = o.marca) AS otras_marcas, p.direccion, m.nombre AS marca, m.uniforme, c.nombre AS canal, p.nombre AS lugar, p.municipio,
      (s.creado_en AT TIME ZONE 'America/Bogota')::text AS creado, v.nombre AS vendedor,
      t.inicio::text, t.fin::text, t.publicado, u.nombre AS impulsadora,
      ct.motivo AS cambio_motivo, ct.detalle AS cambio_detalle
    FROM solicitudes s
    JOIN puntos p ON p.id = s.punto_id
    JOIN canales c ON c.codigo = s.canal
    JOIN marcas m ON m.codigo = s.marca
    JOIN usuarios v ON v.id = s.vendedor_id
    LEFT JOIN turnos t ON t.solicitud_id = s.id AND NOT t.cancelado
    LEFT JOIN usuarios u ON u.id = t.impulsadora_id
    LEFT JOIN LATERAL (SELECT motivo, detalle FROM cambios_turno
      WHERE turno_id = t.id AND detalle NOT IN ('Turno cancelado', ${DETALLE_APROBADO_TURNO}) ORDER BY creado_en DESC LIMIT 1) ct ON true
    WHERE (${veTodas} OR s.vendedor_id = ${usuario.id}) AND s.periodo_id = ${actual.id}
    ORDER BY s.creado_en`,
    sql`SELECT codigo, nombre FROM canales ORDER BY orden`,
    sql`SELECT codigo, nombre FROM marcas`,
  ]);
  const nombreMarca = new Map(marcas.map((m) => [m.codigo as string, m.nombre as string]));
  const todas = ordenarSolicitudes(
    registros.map((s) => ({ ...s, prioridad: s.prioridad as number | null, creadoEn: s.creado_orden as string })),
  );
  const canal = veTodas && canales.some((c) => c.codigo === sp.canal) ? sp.canal : undefined;
  const estadoFiltro = veTodas && ESTADOS.some((e) => e.valor === sp.estado) ? sp.estado : undefined;
  const filas = todas.filter((s) => (!canal || s.canal_codigo === canal) && (!estadoFiltro || s.estado === estadoFiltro));
  const url = (cambios: { canal?: string; estado?: string }) => {
    const q = new URLSearchParams({ p: actual.id });
    const c = "canal" in cambios ? cambios.canal : canal;
    const e = "estado" in cambios ? cambios.estado : estadoFiltro;
    if (c) q.set("canal", c);
    if (e) q.set("estado", e);
    return `/solicitudes?${q}`;
  };
  const cuenta = (f: (s: (typeof todas)[number]) => boolean) => todas.filter(f).length;
  // Trade ve el estado real de cada solicitud; el vendedor lo ve cuando se publica.
  const respondidas = filas.filter((s) => (veTodas || publicado || s.publicado) && s.estado !== "pendiente");
  const resumen = {
    aprobadas: respondidas.filter((s) => s.estado === "aprobada").length,
    noAprobadas: respondidas.filter((s) => s.estado === "rechazada").length,
    conCambios: respondidas.filter((s) => s.estado === "aprobada" && s.cambio_motivo).length,
    enRevision: filas.length - respondidas.length,
  };

  return (
    <>
      <Encabezado
        titulo={veTodas ? "Solicitudes" : "Mis solicitudes"}
        detalle={`${veTodas ? `${todas.length} solicitudes de los vendedores. ` : ""}Se reciben hasta el ${fechaLarga(actual.limite_solicitudes)} a las ${hora(actual.limite_solicitudes)}.`}
      >
        <SelectorPeriodo ruta="/solicitudes" actual={actual} lista={lista} extra={{ canal, estado: estadoFiltro }} />
        {!esGerencia && (
          <Link href="/solicitudes/nueva" className="boton">
            <Icono nombre="mas" className="size-4" /> Nueva solicitud
          </Link>
        )}
      </Encabezado>
      <Avisos ok={sp.ok} error={sp.error} />
      {veTodas && (
        <div className="mb-6 space-y-3">
          <div className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Filtrar por canal">
            <Filtro href={url({ canal: undefined })} activo={!canal}>Todos los canales ({todas.length})</Filtro>
            {canales.map((c) => (
              <Filtro key={c.codigo} href={url({ canal: c.codigo })} activo={canal === c.codigo}>
                {c.nombre} ({cuenta((s) => s.canal_codigo === c.codigo)})
              </Filtro>
            ))}
          </div>
          <div className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Filtrar por estado">
            <Filtro href={url({ estado: undefined })} activo={!estadoFiltro}>Todos los estados</Filtro>
            {ESTADOS.map((e) => (
              <Filtro key={e.valor} href={url({ estado: e.valor })} activo={estadoFiltro === e.valor}>
                {e.texto} ({cuenta((s) => s.estado === e.valor && (!canal || s.canal_codigo === canal))})
              </Filtro>
            ))}
          </div>
          <p className="text-xs text-suave">
            {esGerencia
              ? "Si necesitas que Trade Marketing revise algo, deja un comentario en la solicitud."
              : "Para asignar impulsadora, aprobar o no aprobar, entra a Programación."}
          </p>
        </div>
      )}
      {respondidas.length > 0 && (
        <div className="mb-8 rounded-xl border border-linea bg-panel px-4 py-3">
          <p className="font-semibold">{veTodas ? "Resumen de la semana" : "Respuesta a tus solicitudes de esta semana"}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <span className="text-ok"><strong>{resumen.aprobadas}</strong> aprobadas</span>
            {resumen.noAprobadas > 0 && <span className="text-error"><strong>{resumen.noAprobadas}</strong> no aprobadas</span>}
            {resumen.conCambios > 0 && <span className="text-alerta"><strong>{resumen.conCambios}</strong> con cambios</span>}
            {resumen.enRevision > 0 && <span className="text-suave"><strong>{resumen.enRevision}</strong> en revisión</span>}
          </div>
          {(resumen.noAprobadas > 0 || resumen.conCambios > 0) && (
            <p className="mt-1 text-xs text-suave">El motivo aparece en cada solicitud.</p>
          )}
        </div>
      )}
      {filas.length === 0 && (
        <Vacio>{veTodas ? (todas.length ? "No hay solicitudes con estos filtros." : "Todavía no hay solicitudes en este periodo.") : "No tienes solicitudes en este periodo."}</Vacio>
      )}
      <ul className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {filas.map((s, i) => {
          const visible = veTodas || publicado || s.publicado;
          const estado = !visible || s.estado === "pendiente" ? "En revisión" : s.estado === "aprobada" ? "Aprobada" : "No aprobada";
          return (
            <li key={s.id} className="min-w-0">
              <Portada uniforme={s.uniforme} marca={s.marca}>
                <EtiquetaPortada>{estado}</EtiquetaPortada>
              </Portada>
              <div className="mt-3 flex items-start justify-between gap-2">
                <h2 className="min-w-0 truncate font-semibold">{s.lugar}</h2>
                <span className="shrink-0 text-sm text-suave">#{i + 1}</span>
              </div>
              <p className="text-sm text-suave">{s.municipio} · {s.canal}</p>
              {veTodas && <p className="text-sm font-medium">Vendedor: {s.vendedor}</p>}
              <p className="text-sm text-suave">{fechaCorta(s.fecha)}, {hora(s.hora)}{s.hora_fin ? ` a ${hora(s.hora_fin)}` : ""}</p>
              {s.otras_marcas && <p className="text-sm font-medium text-marca-fuerte">Una sola impulsadora: también lleva {s.otras_marcas}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {s.prioridad && <Insignia tono="marca">Relevancia {PRIORIDADES[s.prioridad]}</Insignia>}
                {s.servicio === "bartender" && <Insignia tono="marca">Bartender</Insignia>}
                {s.extemporanea && <Insignia tono="alerta">Extemporánea</Insignia>}
              </div>
              {s.notas && <p className="mt-2 text-sm">{s.notas}</p>}
              {s.obsequios && <p className="mt-1 text-sm text-suave">Para regalar: {s.obsequios}</p>}
              {s.direccion && <p className="mt-1 text-sm text-suave">Dirección: {s.direccion}</p>}
              {visible && s.estado === "aprobada" && s.impulsadora && (
                <p className="mt-3 rounded-xl bg-ok-claro px-3.5 py-2.5 text-sm text-ok">
                  <strong>Aprobada:</strong> {s.impulsadora} · {fechaCorta(s.inicio)}, {horario(s.inicio, s.fin)}
                </p>
              )}
              {visible && s.estado === "aprobada" && s.cambio_motivo && (
                <div className="mt-2 rounded-xl bg-alerta-claro px-3.5 py-2.5 text-sm text-alerta">
                  <p><strong>Cambio:</strong> {s.cambio_detalle}</p>
                  <p className="mt-1"><strong>Motivo:</strong> {s.cambio_motivo}</p>
                </div>
              )}
              {visible && s.estado === "rechazada" && s.motivo_rechazo && (
                <p className="mt-3 rounded-xl bg-error-claro px-3.5 py-2.5 text-sm text-error"><strong>No aprobada.</strong> Motivo: {s.motivo_rechazo}</p>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="text-xs text-suave">Enviada el {fechaCorta(s.creado)} a las {hora(s.creado)}</p>
                {s.estado === "pendiente" && !s.publicado && s.vendedor_id === usuario.id && (
                  <form action={retirarSolicitud}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="min-h-10 cursor-pointer text-sm font-semibold underline underline-offset-2">Retirar</button>
                  </form>
                )}
              </div>
              <details className="mt-2">
                <summary className="min-h-10 cursor-pointer py-2 text-sm font-semibold underline underline-offset-2">
                  {s.vendedor_id === usuario.id ? "Ver todo lo que enviaste" : "Ver la solicitud completa"}
                </summary>
                <dl className="mt-1 space-y-1.5 rounded-xl bg-gris px-3.5 py-3 text-sm">
                  {[
                    ["Estado", estado],
                    ["Servicio", s.servicio === "bartender" ? "Bartender" : "Impulso"],
                    ["Marca", s.marca],
                    ["Canal", s.canal],
                    ["Fecha", fechaCorta(s.fecha)],
                    ["Horario", s.hora_fin ? `${hora(s.hora)} a ${hora(s.hora_fin)}` : `Desde las ${hora(s.hora)} (sin hora final)`],
                    ["Establecimiento", s.lugar],
                    ["Dirección", s.direccion || "Sin dirección"],
                    ["Municipio", s.municipio],
                    ["Relevancia", s.prioridad ? PRIORIDADES[s.prioridad] : "Sin indicar"],
                    ["Degustación pedida", textoDegustacion(s.degustacion_pedida, s.marca, nombreMarca)],
                    ["Obsequios", s.obsequios || "Ninguno"],
                    ["Notas", s.notas || "Sin notas"],
                    ["Enviada", `${fechaCorta(s.creado)} a las ${hora(s.creado)}`],
                    ...(veTodas ? [["Vendedor", s.vendedor]] : []),
                  ].map(([k, v]) => (
                    <div key={k} className="flex gap-2">
                      <dt className="w-32 shrink-0 text-suave">{k}</dt>
                      <dd className="min-w-0 font-medium break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              {veTodas && (comentarios.get(s.id) ?? []).length > 0 && (
                <ul id={`c-${s.id}`} className="mt-2 space-y-1.5 scroll-mt-28">
                  {(comentarios.get(s.id) ?? []).map((c: { cuerpo: string; fecha: string }, n: number) => (
                    <li key={n} className="rounded-xl bg-gris px-3.5 py-2 text-sm">
                      <p>{c.cuerpo}</p>
                      <p className="mt-0.5 text-xs text-suave">Comentario a Trade · {fechaCorta(c.fecha)}, {hora(c.fecha)}</p>
                    </li>
                  ))}
                </ul>
              )}
              {esGerencia && (
                <details id={(comentarios.get(s.id) ?? []).length ? undefined : `c-${s.id}`} className="mt-2 scroll-mt-28">
                  <summary className="cursor-pointer py-1 text-sm font-semibold underline underline-offset-2">Dejar un comentario a Trade</summary>
                  <form action={comentarSolicitud} className="mt-2 space-y-2">
                    <input type="hidden" name="id" value={s.id} />
                    <label htmlFor={`com-${s.id}`} className="sr-only">Comentario para Trade Marketing</label>
                    <textarea id={`com-${s.id}`} name="comentario" required minLength={3} maxLength={500} rows={2} placeholder="Ej.: Priorizar este punto, es cliente clave." className="campo" />
                    <button className="boton-sec w-full">Enviar a Trade</button>
                  </form>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
