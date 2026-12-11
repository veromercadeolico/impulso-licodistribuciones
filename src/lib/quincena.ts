/**
 * Consolidado de la quincena para la impulsadora: cuántos turnos lleva trabajados y a qué dinero equivalen.
 * Sigue las reglas de la nómina de impulso (planilla SERVICOL-TEMPLEAMOS).
 */

/** Valores de la nómina 1Q dic 2026, por turno. */
export const VALOR_TURNO = 51838;
export const AUXILIO_TRANSPORTE_TURNO = 6667;
export const VALOR_TURNO_TOTAL = VALOR_TURNO + AUXILIO_TRANSPORTE_TURNO;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Quincena de una fecha (YYYY-MM-DD...): 1Q del 1 al 15, 2Q del 16 al último día del mes. */
export function quincenaDe(fecha: string) {
  const [a, m, d] = fecha.slice(0, 10).split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const primera = d <= 15;
  const mm = String(m).padStart(2, "0");
  return {
    desde: `${a}-${mm}-${primera ? "01" : "16"}`,
    hasta: `${a}-${mm}-${primera ? "15" : String(ultimo)}`,
    nombre: `${primera ? "1Q" : "2Q"} ${MESES[m - 1]}`,
    dias: primera ? `1 al 15 de ${MESES[m - 1]}` : `16 al ${ultimo} de ${MESES[m - 1]}`,
  };
}

const minutos = (inicio: string, fin: string) => (Date.parse(fin.replace(" ", "T") + "Z") - Date.parse(inicio.replace(" ", "T") + "Z")) / 60000;

export type TurnoTrabajado = { inicio: string; fin: string };
export type AreaTrabajada = { entrada: string; salida: string };

/**
 * Turnos por día, como en la nómina:
 * - Impulso: se suman las horas programadas del día y turnos = horas ÷ 4, redondeado al medio turno
 *   (el Consumo de noche de 3 h 30 cuenta 1 turno).
 * - Bodega, Oficina o Mercadeo: el día cuenta 1,2 turnos; si sale a las 9:00 PM o después, 2 turnos.
 * Los dos se suman el mismo día (por ejemplo, 1 turno de impulso + 1,2 de bodega = 2,2).
 */
export function turnosPorDia(impulso: TurnoTrabajado[], areas: AreaTrabajada[]) {
  const dias = new Map<string, { horas: number; area: number }>();
  const dia = (f: string) => {
    const k = f.slice(0, 10);
    const x = dias.get(k) ?? { horas: 0, area: 0 };
    dias.set(k, x);
    return x;
  };
  for (const t of impulso) dia(t.inicio).horas += minutos(t.inicio, t.fin) / 60;
  for (const a of areas) {
    // Salir después de medianoche también es salir tarde.
    const tarde = a.salida.slice(0, 10) > a.entrada.slice(0, 10) || Number(a.salida.slice(11, 13)) >= 21;
    const d = dia(a.entrada);
    d.area = Math.max(d.area, tarde ? 2 : 1.2);
  }
  return [...dias]
    .map(([fecha, { horas, area }]) => {
      const impulsoTurnos = Math.round((horas / 4) * 2) / 2;
      return { fecha, horas, impulso: impulsoTurnos, area, turnos: Math.round((impulsoTurnos + area) * 10) / 10 };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}
