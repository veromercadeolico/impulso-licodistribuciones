"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ahoraBogota, hoyBogota, MUNICIPIOS, PRESENTACIONES, SERVICIOS } from "@/lib/formato";
import { enlaceComentario } from "@/lib/comentarios";
import { escapar, notificar } from "@/lib/notificar";
import { asegurarPeriodo } from "@/lib/periodos";
import { esConsumoTarde, horaSegunCanal } from "@/lib/reglas";

/** Error de validación de la solicitud: se muestra en el formulario sin recargar, para no perder lo escrito. */
class ErrorSolicitud extends Error {}
const error = (m: string): never => {
  throw new ErrorSolicitud(m);
};

/** Crea la solicitud. Si algo falta devuelve el aviso y el formulario conserva lo escrito. */
export async function crearSolicitud(datos: FormData): Promise<{ error: string } | undefined> {
  try {
    await guardarSolicitud(datos);
  } catch (e) {
    if (e instanceof ErrorSolicitud) return { error: e.message };
    throw e; // incluye las redirecciones de Next al terminar bien
  }
}

async function guardarSolicitud(datos: FormData) {
  const usuario = await exigirRol("vendedor", "trade");
  const texto = (k: string, max: number) => String(datos.get(k) ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const canal = texto("canal", 20);
  const fecha = texto("fecha", 10);
  const horaPedida = texto("hora", 5);
  // Hora final opcional: si la escriben, el turno va exactamente de la hora de inicio a esa hora.
  const horaFin = texto("hora_fin", 5) || null;
  if (horaFin && (!/^\d{2}:\d{2}$/.test(horaFin) || horaFin === horaPedida)) error("La hora final no es válida: debe ser distinta a la hora de inicio.");
  // Consumo en la noche: 9:00 PM en Armenia y 8:30 PM en los demás municipios (ver horaSegunCanal).
  // Con hora final escrita se respeta el horario tal cual lo pidieron.
  const hora = horaFin ? horaPedida : horaSegunCanal(canal, horaPedida, texto("municipio", 40), fecha);
  const marcas = [...new Set(datos.getAll("marca").map(String))];
  const lugar = texto("lugar", 120);
  const direccion = texto("direccion", 160) || null;
  const municipio = texto("municipio", 40);
  const obsequios = String(datos.get("obsequios") ?? "").trim().slice(0, 300) || null;
  const prioridad = Number(datos.get("prioridad")) || null;
  const servicio = String(datos.get("servicio") ?? "impulso");
  // Bartender: hora final obligatoria y hay que decir si va acompañado de impulsadora (queda escrito en Adicionales).
  const conImpulso = String(datos.get("con_impulso") ?? "");
  if (servicio === "bartender") {
    if (!horaFin) error("Para bartender escribe la hora de inicio y la hora final.");
    if (conImpulso !== "si" && conImpulso !== "no") error("Para bartender indica si va con impulsadora o no.");
  }
  const notaBartender = servicio === "bartender" ? (conImpulso === "si" ? "BARTENDER CON IMPULSADORA" : "BARTENDER SIN IMPULSADORA") : "";
  const notasEscritas = String(datos.get("notas") ?? "").trim();
  const notas = [notaBartender, notasEscritas].filter(Boolean).join(". ").slice(0, 500) || null;
  // Degustación que pide el vendedor (opcional), por marca y por impulsadora: cantidad y presentación.
  const degustacionPorMarca = new Map<string, string | null>();
  const nombresMarca = new Map(
    marcas.length ? (await sql`SELECT codigo, nombre FROM marcas WHERE codigo = ANY(${marcas})`).map((m) => [m.codigo as string, m.nombre as string]) : [],
  );
  for (const m of marcas) {
    const nombre = nombresMarca.get(m) ?? m;
    const cantidad = Number(datos.get(`deg_cant_${m}`)) || 0;
    const presentacion = texto(`deg_pres_${m}`, 20);
    if (cantidad && !presentacion) error(`En ${nombre} escribiste ${cantidad} en Degustación pero falta elegir la Presentación. Elígela o borra la cantidad.`);
    if (!cantidad && presentacion) error(`En ${nombre} elegiste la presentación ${presentacion} pero falta la cantidad de Degustación. Escríbela o deja la presentación en "Selecciona".`);
    if (cantidad && (cantidad < 1 || cantidad > 20 || !Number.isInteger(cantidad))) error(`En ${nombre} la cantidad de degustación debe estar entre 1 y 20.`);
    if (presentacion && !PRESENTACIONES.includes(presentacion)) error(`En ${nombre} la presentación de la degustación no es válida.`);
    degustacionPorMarca.set(m, cantidad ? JSON.stringify({ presentacion, cantidad }) : null);
  }
  if (!SERVICIOS[servicio]) error("Elige el tipo de servicio: Impulso o Bartender.");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) error("Indica la fecha y la hora de la activación.");
  if (fecha < hoyBogota()) error("La fecha de la activación ya pasó.");
  if (marcas.length === 0) error("Selecciona al menos una marca para activar.");
  if (lugar.length < 2) error("Indica el lugar o establecimiento.");
  if (!MUNICIPIOS.includes(municipio)) error("Selecciona el municipio.");
  if (prioridad !== null && ![1, 2, 3].includes(prioridad)) error("La relevancia no es válida.");

  const validas = await sql`SELECT codigo FROM marcas WHERE codigo = ANY(${marcas})`;
  if (validas.length !== marcas.length) error("Alguna de las marcas no es válida.");

  // Trade Marketing puede crear la solicitud a nombre del vendedor dueño del punto, para que cuente en sus informes.
  // Sin vendedor, queda a nombre de quien la crea (eventos de Trade Marketing).
  const esTrade = usuario.rol === "trade";
  let duenoId = usuario.id;
  const vendedorElegido = esTrade ? texto("vendedor", 40) : "";
  if (vendedorElegido) {
    if (!/^[0-9a-f-]{36}$/.test(vendedorElegido)) error("El vendedor no es válido.");
    const [vendedor] = await sql`SELECT id FROM usuarios WHERE id = ${vendedorElegido} AND rol = 'vendedor' AND activo`;
    if (!vendedor) error("El vendedor no es válido o ya no está activo.");
    duenoId = vendedor.id;
  }

  const [punto] = await sql`INSERT INTO puntos (nombre, municipio, direccion)
    VALUES (${lugar}, ${municipio}, ${direccion})
    ON CONFLICT (lower(nombre), lower(municipio)) DO UPDATE SET direccion = COALESCE(EXCLUDED.direccion, puntos.direccion)
    RETURNING id`;
  const periodo = await asegurarPeriodo(fecha);
  // Reparto: una impulsadora por marca (lo normal) o una sola impulsadora que lleva el uniforme de la marca principal
  // y la degustación de todas las marcas marcadas.
  const unaSola = datos.get("reparto") === "una" && marcas.length > 1;
  const principalElegida = texto("principal", 20);
  const principal = unaSola ? (marcas.includes(principalElegida) ? principalElegida : marcas[0]) : null;
  const marcasSolicitud = principal ? [principal] : marcas;
  if (principal) {
    const base = JSON.parse(degustacionPorMarca.get(principal) ?? "{}");
    const otras = marcas.filter((m) => m !== principal).map((m) => ({ marca: m, ...JSON.parse(degustacionPorMarca.get(m) ?? "{}") }));
    degustacionPorMarca.set(principal, JSON.stringify({ ...base, otras }));
  }
  // Evita solicitudes repetidas (por ejemplo, al tocar el botón varias veces): misma persona, lugar, fecha, hora y marca.
  const yaEnviadas = await sql`SELECT DISTINCT marca FROM solicitudes WHERE vendedor_id = ${duenoId} AND punto_id = ${punto.id}
    AND fecha = ${fecha} AND hora = ${hora} AND marca = ANY(${marcasSolicitud}) AND estado <> 'rechazada'`;
  if (yaEnviadas.length === marcasSolicitud.length) {
    redirect(`${usuario.rol === "trade" ? "/programacion" : "/solicitudes"}?p=${periodo.id}&ok=${encodeURIComponent("Esta solicitud ya estaba enviada (mismo lugar, fecha, hora y marcas). No se repitió.")}`);
  }
  if (yaEnviadas.length) {
    error(`Ya enviaste una solicitud igual para ${yaEnviadas.map((m) => m.marca).join(", ")} en este lugar, fecha y hora. Quita esa marca o, si necesitas más impulsadoras, escríbele a Trade Marketing.`);
  }
  // Trade Marketing arma la programación: sus solicitudes nunca son extemporáneas.
  const extemporanea = !esTrade && `${ahoraBogota()}:00` > periodo.limite_solicitudes.slice(0, 19);
  // Una solicitud por impulsadora: cada marca se repite tantas veces como impulsadoras pidieron (1 a 6).
  // El grupo las mantiene unidas.
  const unidades = marcasSolicitud.flatMap((m) => Array<string>(Math.min(6, Math.max(1, Math.trunc(Number(datos.get(`cant_${m}`))) || 1))).fill(m));
  const grupo = unidades.length > 1 ? randomUUID() : null;

  await sql.transaction(
    unidades.map(
      (marca) => sql`INSERT INTO solicitudes (periodo_id, vendedor_id, canal, fecha, hora, hora_fin, marca, punto_id, notas, obsequios, prioridad, extemporanea, grupo, servicio, degustacion_pedida)
        VALUES (${periodo.id}, ${duenoId}, ${canal}, ${fecha}, ${hora}, ${horaFin}, ${marca}, ${punto.id}, ${notas}, ${obsequios}, ${prioridad}, ${extemporanea}, ${grupo}, ${servicio}, ${degustacionPorMarca.get(marca) ?? null}::jsonb)`,
    ),
  );

  if (esConsumoTarde(canal, hora) && !esTrade) {
    // Consumo en la tarde es poco común: Trade Marketing lo confirma antes de aprobar.
    const trade = await sql`SELECT id FROM usuarios WHERE rol = 'trade' AND activo`;
    await notificar(trade.map((u) => u.id), {
      titulo: "Solicitud de Consumo en la tarde",
      cuerpo: `${usuario.nombre} pidió Consumo en la tarde: ${lugar} (${municipio}), ${fecha} a las ${hora}. Confírmala antes de aprobarla.`,
      enlace: `/programacion?p=${periodo.id}`,
    });
  }
  revalidatePath("/solicitudes");
  const cuantas = unidades.length > 1 ? `Se enviaron ${unidades.length} solicitudes, una por impulsadora` : "Solicitud enviada";
  if (esTrade) {
    // Trade va sumando solicitudes y las ve consolidadas en Programación.
    const msg = unidades.length > 1 ? `Se agregaron ${unidades.length} solicitudes a la programación, una por impulsadora.` : "Solicitud agregada a la programación.";
    if (datos.get("despues") === "otra") redirect(`/solicitudes/nueva?ok=${encodeURIComponent(`${msg} (${ahoraBogota().slice(11, 16)})`)}`);
    redirect(`/programacion?p=${periodo.id}&ok=${encodeURIComponent(msg)}`);
  }
  const aviso = extemporanea
    ? `${cuantas} fuera de la fecha límite. Trade Marketing decidirá si alcanza a incluirla.`
    : `${cuantas} a Trade Marketing.`;
  redirect(`/solicitudes?p=${periodo.id}&ok=${encodeURIComponent(aviso)}`);
}

export async function retirarSolicitud(datos: FormData) {
  const usuario = await exigirRol("vendedor", "trade");
  const id = String(datos.get("id"));
  await sql.transaction([
    sql`DELETE FROM turnos t USING solicitudes s WHERE t.solicitud_id = s.id AND s.id = ${id}
      AND s.vendedor_id = ${usuario.id} AND s.estado = 'pendiente' AND NOT t.publicado`,
    sql`DELETE FROM solicitudes s WHERE s.id = ${id} AND s.vendedor_id = ${usuario.id} AND s.estado = 'pendiente'
      AND NOT EXISTS (SELECT 1 FROM turnos t WHERE t.solicitud_id = s.id AND t.publicado)`,
  ]);
  revalidatePath("/solicitudes");
  redirect(`/solicitudes?ok=${encodeURIComponent("Solicitud retirada.")}`);
}

/** La Gerencia comercial deja un comentario sobre una solicitud; le llega a Trade Marketing como aviso y correo. */
export async function comentarSolicitud(datos: FormData) {
  const usuario = await exigirRol("director");
  const id = String(datos.get("id") ?? "");
  const texto = String(datos.get("comentario") ?? "").trim().slice(0, 500);
  const [s] = await sql`SELECT s.periodo_id, s.fecha::text, p.nombre AS lugar, v.nombre AS vendedor
    FROM solicitudes s JOIN puntos p ON p.id = s.punto_id JOIN usuarios v ON v.id = s.vendedor_id WHERE s.id = ${id}`;
  const volver = (tipo: "ok" | "error", m: string): never =>
    redirect(`/solicitudes?${s ? `p=${s.periodo_id}&` : ""}${tipo}=${encodeURIComponent(m)}#c-${id}`);
  if (!s) volver("error", "La solicitud ya no existe.");
  if (texto.length < 3) volver("error", "Escribe el comentario para Trade Marketing.");
  const trade = await sql`SELECT id FROM usuarios WHERE rol = 'trade' AND activo`;
  await notificar(trade.map((t) => t.id), {
    titulo: `Comentario de ${usuario.nombre}: ${s.lugar}`,
    cuerpo: `${usuario.nombre}: ${texto}`,
    enlace: enlaceComentario(s.periodo_id, id),
    correo: true,
    detalleHtml: `<p>Solicitud de ${escapar(s.vendedor)} para ${escapar(s.lugar)}, ${escapar(s.fecha)}.</p>`,
  });
  revalidatePath("/solicitudes");
  revalidatePath("/programacion");
  volver("ok", "Comentario enviado a Trade Marketing.");
}
