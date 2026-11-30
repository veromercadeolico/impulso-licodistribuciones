import { Insignia, Kpi, Tarjeta, Vacio } from "@/components/ui";
import { sql } from "@/lib/db";
import { fechaCorta, hora } from "@/lib/formato";
import { textoVentas, type ItemVendido } from "@/lib/presentaciones";
import { VentasPorPresentacion } from "./VentasPorPresentacion";

export async function MisActivaciones({ periodoId, vendedorId, publicado }: { periodoId: string; vendedorId: string; publicado: boolean }) {
  const filas = await sql`SELECT s.id, s.fecha::text, s.hora::text, s.estado, s.motivo_rechazo, p.nombre AS lugar, p.municipio,
      u.nombre AS impulsadora, r.id IS NOT NULL AS reportado,
      COALESCE((SELECT json_agg(json_build_object('marca', pr.marca, 'descripcion', pr.descripcion, 'ml', pr.ml, 'cantidad', i.cantidad))
        FROM reporte_items i JOIN productos pr ON pr.item = i.producto_item WHERE i.reporte_id = r.id), '[]') AS items
    FROM solicitudes s JOIN puntos p ON p.id = s.punto_id
    LEFT JOIN turnos t ON t.solicitud_id = s.id AND t.publicado AND NOT t.cancelado
    LEFT JOIN usuarios u ON u.id = t.impulsadora_id
    LEFT JOIN reportes_venta r ON r.turno_id = t.id
    WHERE s.vendedor_id = ${vendedorId} AND s.periodo_id = ${periodoId}
    ORDER BY s.fecha, s.hora`;
  if (!filas.length) return <Vacio>No tienes solicitudes en este periodo.</Vacio>;

  const aprobadas = filas.filter((f) => f.estado === "aprobada").length;
  const rechazadas = filas.filter((f) => f.estado === "rechazada").length;
  const vendidos = filas.flatMap((f) => f.items as ItemVendido[]);
  const conVentas = filas.filter((f) => f.reportado).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <Kpi valor={publicado ? String(aprobadas) : "–"} etiqueta="Aprobadas" />
        <Kpi valor={publicado ? String(rechazadas) : "–"} etiqueta="No aprobadas" />
        <Kpi valor={String(conVentas)} etiqueta="Turnos con reporte de ventas" />
      </div>
      <VentasPorPresentacion items={vendidos} titulo="Lo vendido en mis puntos por marca y presentación" />
      <Tarjeta titulo="Ventas en mis puntos">
        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr><th>Fecha</th><th>Punto</th><th>Decisión</th><th>Impulsadora</th><th>Lo vendido</th></tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td className="whitespace-nowrap">{fechaCorta(f.fecha)}, {hora(f.hora)}</td>
                  <td>{f.lugar}<br /><span className="text-xs text-suave">{f.municipio}</span></td>
                  <td>
                    {!publicado || f.estado === "pendiente" ? <Insignia>En revisión</Insignia>
                      : f.estado === "aprobada" ? <Insignia tono="ok">Aprobada</Insignia>
                      : <Insignia tono="error">No aprobada</Insignia>}
                  </td>
                  <td>{f.impulsadora ?? "–"}</td>
                  <td className="text-sm">{!f.reportado ? "–" : textoVentas(f.items as ItemVendido[]) || "Sin ventas"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}
