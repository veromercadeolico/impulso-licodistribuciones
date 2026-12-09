"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirRol } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ahoraBogota, fechaLarga, horario } from "@/lib/formato";
import { notificar } from "@/lib/notificar";

const volver = (tipo: "ok" | "error", mensaje: string): never => redirect(`/bodega?${tipo}=${encodeURIComponent(mensaje)}`);

/** Trade Marketing recibe aviso de lo que asigna o cancela el jefe de bodega, para tenerlo en cuenta al programar. */
async function avisarTrade(autorId: string, titulo: string, cuerpo: string) {
  const trade = await sql`SELECT id FROM usuarios WHERE rol = 'trade' AND activo AND id <> ${autorId}`;
  await notificar(trade.map((t) => t.id), { titulo, cuerpo, enlace: "/bodega" });
}

/** El jefe de bodega (o Trade) asigna un turno de apoyo en bodega a una o varias impulsadoras. Queda confirmado de una vez. */
export async function asignarTurnoBodega(datos: FormData) {
  const autor = await exigirRol("jefe_bodega", "trade");
  const fecha = String(datos.get("fecha") ?? "");
  const desde = String(datos.get("inicio") ?? "");
  const hasta = String(datos.get("fin") ?? "");
  const tarea = String(datos.get("tarea") ?? "").trim() || "Estampillar";
  const personas = [...new Set(datos.getAll("impulsadora").map(String).filter(Boolean))];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) volver("error", "Escoge la fecha del turno.");
  if (!/^\d{2}:\d{2}$/.test(desde) || !/^\d{2}:\d{2}$/.test(hasta)) volver("error", "Escribe la hora de inicio y la hora de salida.");
  if (hasta <= desde) volver("error", "La hora de salida debe ser después de la hora de inicio.");
  if (!personas.length) volver("error", "Escoge al menos una impulsadora.");
  if (tarea.length > 200) volver("error", "La tarea es muy larga (máximo 200 letras).");
  const inicio = `${fecha} ${desde}:00`;
  const fin = `${fecha} ${hasta}:00`;
  if (fin <= ahoraBogota()) volver("error", "Ese horario ya pasó. Escoge una fecha u hora futura.");

  const validas = await sql`SELECT id, nombre FROM usuarios WHERE id = ANY(${personas}::uuid[]) AND rol = 'impulsadora' AND activo`;
  if (validas.length !== personas.length) volver("error", "Alguna de las personas escogidas ya no está activa. Recarga la página.");

  // No se cruza con turnos de impulso ni con otros turnos de bodega de la misma persona.
  const cruces = await sql`
    SELECT u.nombre, 'impulso en ' || p.nombre AS que, t.inicio::text, t.fin::text FROM turnos t
      JOIN usuarios u ON u.id = t.impulsadora_id JOIN puntos p ON p.id = t.punto_id
      WHERE t.impulsadora_id = ANY(${personas}::uuid[]) AND NOT t.cancelado AND t.inicio < ${fin}::timestamp AND t.fin > ${inicio}::timestamp
    UNION ALL
    SELECT u.nombre, 'bodega', b.inicio::text, b.fin::text FROM turnos_bodega b JOIN usuarios u ON u.id = b.impulsadora_id
      WHERE b.impulsadora_id = ANY(${personas}::uuid[]) AND NOT b.cancelado AND b.inicio < ${fin}::timestamp AND b.fin > ${inicio}::timestamp`;
  if (cruces.length) {
    volver("error", `No se asignó ningún turno porque se cruza con otro: ${cruces.map((c) => `${c.nombre} (${c.que}, ${horario(c.inicio, c.fin)})`).join("; ")}.`);
  }

  await sql`INSERT INTO turnos_bodega (impulsadora_id, inicio, fin, tarea, asignado_por)
    SELECT id, ${inicio}::timestamp, ${fin}::timestamp, ${tarea}, ${autor.id} FROM usuarios WHERE id = ANY(${personas}::uuid[])`;

  const cuando = `${fechaLarga(inicio)}, de ${horario(inicio, fin)}`;
  await notificar(personas, {
    titulo: "Turno de apoyo en bodega",
    cuerpo: `${autor.nombre} te asignó un turno en bodega el ${cuando}: ${tarea}. Al llegar, registra tu entrada en "¿Dónde trabajas hoy?" → Bodega.`,
    enlace: "/turnos",
  });
  const nombres = validas.map((v) => v.nombre).join(", ");
  await avisarTrade(autor.id, "Turno de bodega asignado", `${autor.nombre} asignó turno en bodega a ${nombres} el ${cuando} (${tarea}).`);
  revalidatePath("/bodega");
  volver("ok", personas.length === 1 ? "Turno asignado. La impulsadora ya recibió el aviso." : `${personas.length} turnos asignados. Las impulsadoras ya recibieron el aviso.`);
}

/** Cancela un turno de bodega que aún no ha terminado y avisa a la impulsadora. */
export async function cancelarTurnoBodega(datos: FormData) {
  const autor = await exigirRol("jefe_bodega", "trade");
  const id = String(datos.get("id") ?? "");
  const [t] = await sql`UPDATE turnos_bodega b SET cancelado = true FROM usuarios u
    WHERE b.id = ${id}::uuid AND u.id = b.impulsadora_id AND NOT b.cancelado AND b.fin > ${ahoraBogota()}::timestamp
    RETURNING b.impulsadora_id, b.inicio::text, b.fin::text, b.tarea, u.nombre`;
  if (!t) volver("error", "Ese turno ya no se puede cancelar.");
  const cuando = `${fechaLarga(t.inicio)}, de ${horario(t.inicio, t.fin)}`;
  await notificar([t.impulsadora_id], {
    titulo: "Turno de bodega cancelado",
    cuerpo: `${autor.nombre} canceló tu turno en bodega del ${cuando} (${t.tarea}).`,
    enlace: "/turnos",
  });
  await avisarTrade(autor.id, "Turno de bodega cancelado", `${autor.nombre} canceló el turno en bodega de ${t.nombre} del ${cuando}.`);
  revalidatePath("/bodega");
  volver("ok", `Turno de ${t.nombre} cancelado. Ya recibió el aviso.`);
}
