import { Tarjeta } from "@/components/ui";
import { numero } from "@/lib/formato";
import { presentacionesUsadas, resumirVentas, type ItemVendido } from "@/lib/presentaciones";

const ENCABEZADO: Record<string, string> = {
  Shot: "Shots", Cuarto: "Cuartos (250)", Media: "Medias (375)", Botella: "Botellas (750)", Litro: "Litros (1.000)",
  Garrafa: "Garrafas (1.500)", Barrilito: "Barrilitos", Lata: "Latas",
};

/** Tabla de ventas por marca y presentación, sin sumar tamaños distintos. */
export function VentasPorPresentacion({ items, titulo = "Ventas por marca y presentación" }: { items: ItemVendido[]; titulo?: string }) {
  const lineas = resumirVentas(items);
  if (!lineas.length) return null;
  const columnas = presentacionesUsadas(lineas);
  return (
    <Tarjeta titulo={titulo}>
      <div className="overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr>
              <th>Marca</th>
              {columnas.map((c) => <th key={c} className="num">{ENCABEZADO[c]}</th>)}
            </tr>
          </thead>
          <tbody>
            {lineas.map((l) => (
              <tr key={l.linea}>
                <td className="whitespace-nowrap">{l.linea}</td>
                {columnas.map((c) => <td key={c} className="num">{l.cantidades[c] ? numero(l.cantidades[c]) : ""}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-suave">Cada presentación se cuenta por separado: no se suman medias con botellas, litros o garrafas. Cheers (700 ml) va en botellas.</p>
    </Tarjeta>
  );
}
