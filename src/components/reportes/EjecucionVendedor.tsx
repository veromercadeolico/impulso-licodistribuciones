import { Insignia, Tarjeta, Vacio } from "@/components/ui";
import { sql } from "@/lib/db";
import { fechaCorta, hora } from "@/lib/formato";
import { textoVentas, type ItemVendido } from "@/lib/presentaciones";
import type { EstadoCumplimiento } from "@/lib/reglas";
import { agrupar, turnosDelPeriodo } from "@/lib/reportes";

const ESTADO: Record<EstadoCumplimiento, { texto: string; tono?: "ok" | "error" | "alerta" }> = {
  cumplido: { texto: "Cumplido", tono: "ok" },
  tiempo_incompleto: { texto: "Tiempo incompleto", tono: "alerta" },
  cambio_pdv: { texto: "Cambio de PDV", tono: "alerta" },
  falta_ventas: { texto: "Falta ventas", tono: "error" },
  falta_entrada: { texto: "Falta entrada", tono: "error" },
  sin_reportes: { texto: "Sin reportes", tono: "error" },
};

/** Ejecución de turnos por punto de venta, agrupada por el vendedor dueño de cada solicitud. Solo consulta. */
export async function EjecucionVendedor({ periodoId }: { periodoId: string }) {
  const [turnos, extra] = await Promise.all([
    turnosDelPeriodo(periodoId),
    sql`SELECT t.id, COALESCE(v.nombre, 'Sin solicitud') AS vendedor, v.rol AS vendedor_rol, c.nombre AS canal_vendedor,
        COALESCE((SELECT json_agg(json_build_object('marca', pr.marca, 'descripcion', pr.descripcion, 'ml', pr.ml, 'cantidad', i.cantidad))
          FROM reportes_venta r JOIN reporte_items i ON i.reporte_id = r.id JOIN productos pr ON pr.item = i.producto_item
          WHERE r.turno_id = t.id), '[]') AS items
      FROM turnos t LEFT JOIN solicitudes s ON s.id = t.solicitud_id LEFT JOIN usuarios v ON v.id = s.vendedor_id
      LEFT JOIN canales c ON c.codigo = v.canal
      WHERE t.periodo_id = ${periodoId} AND t.publicado AND NOT t.cancelado`,
  ]);
  if (!turnos.length) return <Vacio>Este periodo todavía no tiene turnos publicados.</Vacio>;
  const porId = new Map(extra.map((e) => [e.id, e]));
  const filas = turnos.map((t) => {
    const e = porId.get(t.id);
    return {
      ...t,
      vendedor: String(e?.vendedor ?? "Sin solicitud"),
      vendedor_rol: (e?.vendedor_rol ?? null) as string | null,
      canal_vendedor: (e?.canal_vendedor ?? null) as string | null,
      items: (e?.items ?? []) as ItemVendido[],
    };
  });
  const grupos = agrupar(filas, (f) => f.vendedor).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  return (
    <div className="space-y-5">
      <p className="text-sm text-suave">
        Cada turno aparece con el vendedor que hizo la solicitud. Las solicitudes creadas por Trade Marketing sin vendedor salen como eventos de Trade Marketing.
        Turno cumplido = entrada, salida y reporte de ventas, con al menos el 80 % del tiempo programado.
      </p>
      {grupos.map(([vendedor, l]) => {
        const medidos = l.filter((t) => t.terminado);
        const cumplidos = medidos.filter((t) => t.estado === "cumplido").length;
        const etiqueta = l[0].vendedor_rol === "trade" ? `${vendedor} · Trade Marketing (eventos)` : `${vendedor}${l[0].canal_vendedor ? ` · ${l[0].canal_vendedor}` : ""}`;
        const total = textoVentas(l.flatMap((t) => t.items));
        return (
          <Tarjeta key={vendedor} titulo={`${etiqueta} · ${cumplidos} de ${medidos.length} turnos cumplidos`}>
            <div className="overflow-x-auto">
              <table className="tabla">
                <thead>
                  <tr><th>Fecha</th><th>Establecimiento</th><th>Impulsadora</th><th>Entrada – salida</th><th>Resultado</th><th>Lo vendido</th></tr>
                </thead>
                <tbody>
                  {l.map((t) => (
                    <tr key={t.id}>
                      <td className="whitespace-nowrap">{fechaCorta(t.inicio)}</td>
                      <td>{t.lugar}<br /><span className="text-xs text-suave">{t.municipio}</span></td>
                      <td className="whitespace-nowrap">{t.impulsadora}</td>
                      <td className="whitespace-nowrap">{t.entrada_hora ? hora(t.entrada_hora) : "–"} – {t.salida_hora ? hora(t.salida_hora) : "–"}</td>
                      <td>{t.terminado ? <Insignia tono={ESTADO[t.estado].tono}>{ESTADO[t.estado].texto}</Insignia> : <Insignia>Por ejecutar</Insignia>}</td>
                      <td className="text-sm">{textoVentas(t.items) || (t.con_ventas ? "Sin ventas" : "–")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {total && <p className="mt-3 text-sm"><span className="font-semibold">Total vendido:</span> {total}</p>}
          </Tarjeta>
        );
      })}
    </div>
  );
}
