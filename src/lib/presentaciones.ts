/**
 * Ventas por marca y presentación. No se suman unidades de tamaños distintos: una media (375 ml),
 * una botella (750 ml), un litro y una garrafa se cuentan por separado, como en la relación de ventas.
 */

export type ItemVendido = { marca: string; descripcion: string; ml: number; cantidad: number };
export type LineaVendida = { linea: string; cantidades: Record<string, number> };

/** Presentaciones en el orden en que se muestran. */
export const PRESENTACIONES_VENTA = ["Shot", "Cuarto", "Media", "Botella", "Litro", "Garrafa", "Barrilito", "Lata"] as const;
const PLURAL: Record<string, string> = {
  Shot: "shots", Cuarto: "cuartos", Media: "medias", Botella: "botellas", Litro: "litros", Garrafa: "garrafas", Barrilito: "barrilitos", Lata: "latas",
};

export function presentacionDe(ml: number): string {
  if (ml <= 60) return "Shot";
  if (ml <= 250) return "Cuarto";
  if (ml < 300) return "Lata";
  if (ml <= 400) return "Media";
  if (ml <= 800) return "Botella";
  if (ml <= 1000) return "Litro";
  if (ml <= 1750) return "Garrafa";
  return "Barrilito";
}

const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\bDe\b/g, "de");

const ORDEN_LINEAS = [
  "Aguardiente Amarillo", "Aguardiente Cristal", "Cristal XS", "RVC Tradicional", "RVC Esencial", "RVC Carta de Oro",
  "RVC Juan de la Cruz", "RVC 8 años", "RVC 15 años", "RVC 21 años", "RVC Roble Blanco", "RVC Oscuro", "Cheers",
];

/** Marca o línea de producto con la que se agrupan las ventas. */
export function lineaDe(marca: string, descripcion: string): string {
  const m = marca.toUpperCase();
  const d = descripcion.toUpperCase();
  if (m === "AMARILLO DE MANZANARES") return "Aguardiente Amarillo";
  if (m === "CRISTAL") return /\bXS\b/.test(d) ? "Cristal XS" : "Aguardiente Cristal";
  if (m === "RON VIEJO DE CALDAS") {
    if (d.includes("ESENCIAL")) return "RVC Esencial";
    if (d.includes("CARTA DE ORO")) return "RVC Carta de Oro";
    if (d.includes("JUAN DE LA CRUZ")) return "RVC Juan de la Cruz";
    if (d.includes("8 AÑOS")) return "RVC 8 años";
    if (/15\s?A\b|RESERVA/.test(d)) return "RVC 15 años";
    if (/21\s?A\b|DORMIDO/.test(d)) return "RVC 21 años";
    if (d.includes("ROBLE BLANCO")) return "RVC Roble Blanco";
    if (d.includes("OSCURO")) return "RVC Oscuro";
    return "RVC Tradicional";
  }
  if (m === "BOSQUE DE INDIAS") return "Gin Bosque de Indias";
  return titulo(marca);
}

/** Agrupa lo vendido por línea y presentación, en el orden de las marcas de la casa. */
export function resumirVentas(items: ItemVendido[]): LineaVendida[] {
  const mapa = new Map<string, Record<string, number>>();
  for (const i of items) {
    if (!i.cantidad) continue;
    const linea = lineaDe(i.marca, i.descripcion);
    const p = presentacionDe(i.ml);
    const c = mapa.get(linea) ?? {};
    c[p] = (c[p] ?? 0) + i.cantidad;
    mapa.set(linea, c);
  }
  const pos = (l: string) => (ORDEN_LINEAS.indexOf(l) === -1 ? ORDEN_LINEAS.length : ORDEN_LINEAS.indexOf(l));
  return [...mapa.entries()]
    .map(([linea, cantidades]) => ({ linea, cantidades }))
    .sort((a, b) => pos(a.linea) - pos(b.linea) || a.linea.localeCompare(b.linea));
}

/** Presentaciones que aparecen en el resumen, en orden. */
export function presentacionesUsadas(lineas: LineaVendida[]): string[] {
  return PRESENTACIONES_VENTA.filter((p) => lineas.some((l) => l.cantidades[p]));
}

/** "8 botellas · 6 medias" (de mayor a menor tamaño). */
export function textoCantidades(cantidades: Record<string, number>): string {
  return [...PRESENTACIONES_VENTA].reverse()
    .filter((p) => cantidades[p])
    .map((p) => `${cantidades[p]} ${cantidades[p] === 1 ? p.toLowerCase() : PLURAL[p]}`)
    .join(" · ");
}

/** "Aguardiente Amarillo: 8 botellas · 6 medias; RVC Tradicional: 2 botellas · 3 medias". */
export function textoVentas(items: ItemVendido[]): string {
  return resumirVentas(items).map((l) => `${l.linea}: ${textoCantidades(l.cantidades)}`).join("; ");
}
