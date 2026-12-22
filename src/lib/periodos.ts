import { sql } from "./db";
import { hoyBogota, sumarDias } from "./formato";
import { periodoDeFecha } from "./reglas";

export type Periodo = {
  id: string;
  fecha_inicio: string;
  fecha_fin: string;
  limite_solicitudes: string;
  estado: "abierto" | "publicado";
};

// Desde diciembre de 2026 las semanas van de martes a lunes. Una semana que empieza otro día en esas fechas es
// sobrante (por ejemplo, la que crea una versión vieja de la app conectada a la misma base) y no se usa:
// las consultas de abajo la filtran con (fecha_inicio < '2026-12-01' OR EXTRACT(dow FROM fecha_inicio) = 2).
// Excepción: la semana de Navidad de 2026 se parte en dos (22 al 24 y 25 al 28) para aprobarlas por separado,
// por eso también se acepta el periodo que empieza el viernes 25 de diciembre.

export async function asegurarPeriodo(fecha: string): Promise<Periodo> {
  // Si la fecha ya cae en un periodo guardado (por ejemplo los de jueves a miércoles), se usa ese.
  const [existente] = await sql`SELECT * FROM periodos WHERE fecha_inicio <= ${fecha} AND fecha_fin >= ${fecha}
      AND (fecha_inicio < '2026-12-01' OR EXTRACT(dow FROM fecha_inicio) = 2 OR fecha_inicio = '2026-12-25')
    ORDER BY fecha_inicio DESC LIMIT 1`;
  if (existente) return existente as Periodo;
  const { inicio, fin, limite } = periodoDeFecha(fecha);
  await sql`INSERT INTO periodos (fecha_inicio, fecha_fin, limite_solicitudes)
    VALUES (${inicio}, ${fin}, ${limite}) ON CONFLICT (fecha_inicio) DO NOTHING`;
  const filas = await sql`SELECT * FROM periodos WHERE fecha_inicio = ${inicio}`;
  return filas[0] as Periodo;
}

/** Hasta el miércoles se trabaja la semana en curso; desde el jueves (cierre de solicitudes), la que empieza el martes siguiente. */
export async function periodoSeleccionado(id?: string): Promise<{ actual: Periodo; lista: Periodo[] }> {
  const vigente = await asegurarPeriodo(sumarDias(hoyBogota(), 5));
  const lista = (await sql`SELECT * FROM periodos WHERE (fecha_inicio < '2026-12-01' OR EXTRACT(dow FROM fecha_inicio) = 2 OR fecha_inicio = '2026-12-25')
    ORDER BY fecha_inicio DESC LIMIT 16`) as Periodo[];
  const actual = (id && lista.find((p) => p.id === id)) || vigente;
  return { actual, lista };
}

export function diasDePeriodo(p: Periodo): string[] {
  const dias: string[] = [];
  for (let d = p.fecha_inicio.slice(0, 10); d <= p.fecha_fin.slice(0, 10) && dias.length < 14; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}
