/**
 * Ventas del reporte. En los puntos con varios bares (p. ej. Mall Centenario) la impulsadora escribe
 * cada establecimiento activado y lo que vendió en él; el total por producto del turno es la suma de todos.
 */

export type ItemVenta = { item: number; cantidad: number };
export type EstablecimientoVenta = { nombre: string; items: ItemVenta[] };

type Lector = { entries(): IterableIterator<[string, unknown]> | Iterable<[string, unknown]> };

export const MAX_ESTABLECIMIENTOS = 20;

function leerItems(pares: [string, unknown][], prefijo: string): { error: string } | { items: ItemVenta[] } {
  const items = pares
    .filter(([k]) => k.startsWith(prefijo) && /^\d+$/.test(k.slice(prefijo.length)))
    .map(([k, v]) => ({ item: Number(k.slice(prefijo.length)), cantidad: Number(String(v ?? "").trim() || 0) }))
    .filter((x) => x.cantidad !== 0);
  if (items.some((x) => !Number.isInteger(x.cantidad) || x.cantidad < 0)) return { error: "Las cantidades deben ser números enteros." };
  return { items };
}

/** Suma las cantidades por producto. */
export function totalizar(lista: ItemVenta[]): ItemVenta[] {
  const mapa = new Map<number, number>();
  for (const x of lista) mapa.set(x.item, (mapa.get(x.item) ?? 0) + x.cantidad);
  return [...mapa.entries()].map(([item, cantidad]) => ({ item, cantidad }));
}

/** Lee las cantidades del formulario: campos p_<item>, o e<n>_nombre y e<n>_p_<item> si el punto tiene varios bares. */
export function leerVentas(
  datos: Lector,
  variosEstablecimientos: boolean,
): { error: string } | { items: ItemVenta[]; establecimientos: EstablecimientoVenta[] | null } {
  const pares = [...datos.entries()] as [string, unknown][];
  if (!variosEstablecimientos) {
    const r = leerItems(pares, "p_");
    return "error" in r ? r : { items: r.items, establecimientos: null };
  }

  const indices = [...new Set(pares.map(([k]) => /^e(\d+)_nombre$/.exec(k)?.[1]).filter((n): n is string => !!n))]
    .map(Number)
    .sort((a, b) => a - b);
  const establecimientos: EstablecimientoVenta[] = [];
  for (const n of indices) {
    const nombre = String(pares.find(([k]) => k === `e${n}_nombre`)?.[1] ?? "").trim().slice(0, 100);
    const r = leerItems(pares, `e${n}_p_`);
    if ("error" in r) return r;
    if (!nombre && !r.items.length) continue;
    if (!nombre) return { error: "Escribe el nombre de cada establecimiento donde registraste ventas." };
    establecimientos.push({ nombre, items: r.items });
  }
  if (!establecimientos.length) return { error: "Escribe al menos un establecimiento activado." };
  if (establecimientos.length > MAX_ESTABLECIMIENTOS) return { error: `Puedes reportar hasta ${MAX_ESTABLECIMIENTOS} establecimientos.` };
  return { items: totalizar(establecimientos.flatMap((e) => e.items)), establecimientos };
}

type FilaTurno = { turno_id: string; item: number; cantidad: number };

/**
 * Si el reporte de un turno trae ventas por establecimiento, reemplaza sus filas de total por producto
 * por una fila por bar y producto. Las filas de los demás turnos quedan igual, con establecimiento null.
 */
export function separarPorEstablecimiento<T extends FilaTurno>(
  filas: (T & { establecimientos: EstablecimientoVenta[] | null })[],
): (T & { establecimiento: string | null })[] {
  const salida: (T & { establecimiento: string | null })[] = [];
  const vistos = new Set<string>();
  for (const fila of filas) {
    const { establecimientos, ...datos } = fila;
    if (!establecimientos?.length) {
      salida.push({ ...(datos as unknown as T), establecimiento: null });
      continue;
    }
    if (vistos.has(fila.turno_id)) continue;
    vistos.add(fila.turno_id);
    const delTurno = filas.filter((x) => x.turno_id === fila.turno_id);
    for (const bar of establecimientos) {
      for (const it of bar.items) {
        const base = delTurno.find((x) => x.item === it.item);
        if (!base) continue;
        const { establecimientos: _omitido, ...resto } = base;
        salida.push({ ...(resto as unknown as T), cantidad: it.cantidad, establecimiento: bar.nombre });
      }
    }
  }
  return salida;
}
