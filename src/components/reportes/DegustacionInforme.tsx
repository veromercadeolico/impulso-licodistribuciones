import { Kpi, Tarjeta, Vacio } from "@/components/ui";
import { sql } from "@/lib/db";
import { fechaCorta, numero } from "@/lib/formato";

const plural = (p: string, n: number) => (n === 1 ? p.toLowerCase() : `${p.toLowerCase()}s`);

/** Degustación y obsequios entregados en los turnos: asignado, usado y sobrante. Solo consulta. */
export async function DegustacionInforme({ periodoId }: { periodoId: string }) {
  const filas = await sql`SELECT d.id, d.marca, COALESCE(m.nombre, d.marca) AS marca_nombre, d.presentacion, d.tipo, d.asignado, d.usado, d.sobrante,
      t.inicio::text, p.nombre AS lugar, p.municipio, u.nombre AS impulsadora, COALESCE(v.nombre, '') AS vendedor
    FROM degustacion d JOIN turnos t ON t.id = d.turno_id LEFT JOIN marcas m ON m.codigo = d.marca
    JOIN puntos p ON p.id = t.punto_id JOIN usuarios u ON u.id = t.impulsadora_id
    LEFT JOIN solicitudes s ON s.id = t.solicitud_id LEFT JOIN usuarios v ON v.id = s.vendedor_id
    WHERE t.periodo_id = ${periodoId} AND t.publicado AND NOT t.cancelado
    ORDER BY t.inicio, p.nombre, d.marca, d.presentacion`;
  if (!filas.length) return <Vacio>Este periodo no tiene degustación ni obsequios asignados.</Vacio>;

  const consolidado = new Map<string, { marca: string; presentacion: string; tipo: string; asignado: number; usado: number; sobrante: number; pendiente: number }>();
  for (const f of filas) {
    const k = `${f.tipo}|${f.marca_nombre}|${f.presentacion}`;
    const c = consolidado.get(k) ?? { marca: f.marca_nombre, presentacion: f.presentacion, tipo: f.tipo, asignado: 0, usado: 0, sobrante: 0, pendiente: 0 };
    c.asignado += f.asignado;
    if (f.usado == null) c.pendiente += f.asignado;
    else { c.usado += f.usado; c.sobrante += f.sobrante ?? 0; }
    consolidado.set(k, c);
  }
  const lista = [...consolidado.values()].sort((a, b) => a.tipo.localeCompare(b.tipo) || a.marca.localeCompare(b.marca) || a.presentacion.localeCompare(b.presentacion));
  const tipoTexto = (t: string) => (t === "obsequio" ? "Obsequio" : "Degustación");
  // Indicadores por turno: no se suman presentaciones distintas (botellas, medias, shots).
  const clave = (f: (typeof filas)[number]) => `${f.inicio}|${f.lugar}|${f.impulsadora}`;
  const turnosCon = new Set(filas.map(clave));
  const turnosPendientes = new Set(filas.filter((f) => f.usado == null).map(clave));
  const productos = new Set(lista.map((c) => `${c.marca}|${c.presentacion}`)).size;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi valor={String(turnosCon.size)} etiqueta="Turnos con degustación u obsequios" />
        <Kpi valor={String(turnosCon.size - turnosPendientes.size)} etiqueta="Turnos con uso y sobrante reportados" />
        <Kpi valor={String(turnosPendientes.size)} etiqueta="Turnos sin reporte de uso" tono={turnosPendientes.size ? "error" : undefined} />
        <Kpi valor={numero(productos)} etiqueta="Productos distintos entregados" />
      </div>
      <Tarjeta titulo="Consolidado por producto">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead><tr><th>Tipo</th><th>Marca</th><th>Presentación</th><th className="num">Asignado</th><th className="num">Usado</th><th className="num">Sobrante</th><th className="num">Sin reporte</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={`${c.tipo}${c.marca}${c.presentacion}`}>
                  <td>{tipoTexto(c.tipo)}</td><td>{c.marca}</td><td>{c.presentacion}</td>
                  <td className="num">{c.asignado}</td><td className="num">{c.usado}</td><td className="num">{c.sobrante}</td>
                  <td className={`num ${c.pendiente ? "text-error font-semibold" : ""}`}>{c.pendiente || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-suave">Las unidades se cuentan por presentación: no se suman medias con botellas. "Sin reporte" = la impulsadora aún no registró cuánto usó.</p>
      </Tarjeta>
      <Tarjeta titulo="Detalle por turno">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead><tr><th>Fecha</th><th>Establecimiento</th><th>Impulsadora</th><th>Vendedor</th><th>Producto</th><th className="num">Asignado</th><th className="num">Usado</th><th className="num">Sobrante</th></tr></thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td className="whitespace-nowrap">{fechaCorta(f.inicio)}</td>
                  <td>{f.lugar}<br /><span className="text-xs text-suave">{f.municipio}</span></td>
                  <td className="whitespace-nowrap">{f.impulsadora}</td>
                  <td className="whitespace-nowrap">{f.vendedor || "–"}</td>
                  <td>{f.asignado} {plural(f.presentacion, f.asignado)} {f.marca_nombre}{f.tipo === "obsequio" ? " · obsequio" : ""}</td>
                  <td className="num">{f.asignado}</td>
                  <td className="num">{f.usado ?? "–"}</td>
                  <td className="num">{f.sobrante ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}
