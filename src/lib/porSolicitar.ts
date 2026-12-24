/** Degustación y obsequios que la impulsadora debe solicitar para sus próximos turnos: marca y cantidad. */

export type FilaPorSolicitar = {
  turno_id: string;
  inicio: string;
  fin: string;
  lugar: string;
  municipio: string;
  marca: string;
  marca_nombre: string;
  uniforme: string;
  presentacion: string;
  asignado: number;
  tipo: string;
};
export type ProductoPorSolicitar = { clave: string; cantidad: number; unidad: string; marca: string; uniforme: string; obsequio: boolean };

const PLURAL: Record<string, string> = {
  Media: "medias", Botella: "botellas", Litro: "litros", Tetra: "tetras", Cuarto: "cuartos", Shot: "shots", Coctel: "cócteles",
};
const SINGULAR: Record<string, string> = { Coctel: "cóctel" };
const ORDEN = ["Botella", "Litro", "Tetra", "Media", "Cuarto", "Shot", "Coctel"];

/** Los cócteles de ron son Daiquirí (igual que en el Excel y en la pestaña de degustación). */
const nombreMarca = (f: FilaPorSolicitar) => (f.marca === "RVC" && f.presentacion === "Coctel" ? "Daiquirí de ron" : f.marca_nombre);

/** Suma por producto (marca, presentación y si es para degustar o regalar). Las presentaciones distintas no se mezclan. */
export function sumarProductos(filas: FilaPorSolicitar[]): ProductoPorSolicitar[] {
  const mapa = new Map<string, { f: FilaPorSolicitar; cantidad: number }>();
  for (const f of filas) {
    if (!(f.asignado > 0)) continue;
    const clave = `${f.tipo}|${f.marca}|${f.presentacion}`;
    const previo = mapa.get(clave);
    mapa.set(clave, { f, cantidad: (previo?.cantidad ?? 0) + f.asignado });
  }
  const pos = (p: string) => (ORDEN.includes(p) ? ORDEN.indexOf(p) : ORDEN.length);
  return [...mapa]
    .sort(([, a], [, b]) =>
      Number(a.f.tipo === "obsequio") - Number(b.f.tipo === "obsequio") ||
      a.f.marca.localeCompare(b.f.marca) || pos(a.f.presentacion) - pos(b.f.presentacion))
    .map(([clave, { f, cantidad }]) => ({
      clave,
      cantidad,
      unidad: cantidad === 1 ? SINGULAR[f.presentacion] ?? f.presentacion.toLowerCase() : PLURAL[f.presentacion] ?? f.presentacion.toLowerCase(),
      marca: nombreMarca(f),
      uniforme: f.uniforme,
      obsequio: f.tipo === "obsequio",
    }));
}

/** Un bloque por turno, en orden de fecha, con lo que se debe solicitar para ese turno. */
export function porTurno(filas: FilaPorSolicitar[]) {
  const turnos = new Map<string, FilaPorSolicitar[]>();
  for (const f of filas) turnos.set(f.turno_id, [...(turnos.get(f.turno_id) ?? []), f]);
  return [...turnos.values()]
    .map((fs) => ({ id: fs[0].turno_id, inicio: fs[0].inicio, fin: fs[0].fin, lugar: fs[0].lugar, municipio: fs[0].municipio, productos: sumarProductos(fs) }))
    .filter((t) => t.productos.length > 0)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}
