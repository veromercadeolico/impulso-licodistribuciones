// Tarde y noche de un turno, para el equipo del día del Excel de Programación.
// Las fechas llegan como texto de Postgres: "2026-12-12 13:00:00".

/** El turno empieza en la noche (6 PM o después). */
export const esNoche = (inicio: string) => Number(inicio.slice(11, 13)) >= 18;

/** Un turno largo de tarde (por ejemplo, un evento de 1 PM a 10:30 PM) también ocupa la noche si termina después de las 8 PM. */
export const ocupaNoche = (t: { inicio: string; fin: string }) =>
  esNoche(t.inicio) ||
  t.fin.slice(0, 10) > t.inicio.slice(0, 10) ||
  Number(t.fin.slice(11, 13)) * 60 + Number(t.fin.slice(14, 16)) > 20 * 60;
