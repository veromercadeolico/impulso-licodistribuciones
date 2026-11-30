import assert from "node:assert/strict";
import { test } from "node:test";
import { lineaDe, presentacionDe, presentacionesUsadas, resumirVentas, textoCantidades, textoVentas } from "./presentaciones.ts";

const AA = "AMARILLO DE MANZANARES";
const RVC = "RON VIEJO DE CALDAS";

test("presentación según los mililitros", () => {
  assert.equal(presentacionDe(375), "Media");
  assert.equal(presentacionDe(750), "Botella");
  assert.equal(presentacionDe(700), "Botella");
  assert.equal(presentacionDe(1000), "Litro");
  assert.equal(presentacionDe(1500), "Garrafa");
  assert.equal(presentacionDe(1750), "Garrafa");
  assert.equal(presentacionDe(250), "Cuarto");
  assert.equal(presentacionDe(269), "Lata");
  assert.equal(presentacionDe(50), "Shot");
  assert.equal(presentacionDe(2000), "Barrilito");
});

test("línea de producto", () => {
  assert.equal(lineaDe(AA, "AGUARDIENTE AMARILLO TETRA 1000 ML 24G"), "Aguardiente Amarillo");
  assert.equal(lineaDe("CRISTAL", "AGUARDIENTE CRISTAL XS 375ML"), "Cristal XS");
  assert.equal(lineaDe("CRISTAL", "AGUARDIENTE. CRISTAL 375 ML"), "Aguardiente Cristal");
  assert.equal(lineaDe(RVC, "RON VIEJO CALDAS 750 ML"), "RVC Tradicional");
  assert.equal(lineaDe(RVC, "LICOR DE RVC ESENCIAL 375 VIDRIO 29°"), "RVC Esencial");
  assert.equal(lineaDe(RVC, "RON VIEJO DE CALDAS 8 CARTA DE ORO 750"), "RVC Carta de Oro");
  assert.equal(lineaDe(RVC, "RON VIEJO DE CALDAS G.RESERVA 15A 750 ML"), "RVC 15 años");
  assert.equal(lineaDe(RVC, "RON VIEJO DE CALDAS L.DORMIDO 21A 750 ML"), "RVC 21 años");
  assert.equal(lineaDe("COCTEL DE AMARILLO", "MULE AGUARDIENTE AMARILLO (LATA)"), "Coctel de Amarillo");
});

test("no suma tamaños distintos: el reporte de la Viejoteca El Duende", () => {
  const items = [
    { marca: AA, descripcion: "AGUARDIENTE AMARILLO 375 ML 24 GRADOS", ml: 375, cantidad: 6 },
    { marca: AA, descripcion: "AGUARDIENTE AMARILLO 750 ML 24 GRADOS", ml: 750, cantidad: 8 },
    { marca: RVC, descripcion: "RON VIEJO CALDAS 375 ML", ml: 375, cantidad: 3 },
    { marca: RVC, descripcion: "RON VIEJO CALDAS 750 ML", ml: 750, cantidad: 2 },
  ];
  assert.deepEqual(resumirVentas(items), [
    { linea: "Aguardiente Amarillo", cantidades: { Media: 6, Botella: 8 } },
    { linea: "RVC Tradicional", cantidades: { Media: 3, Botella: 2 } },
  ]);
  assert.equal(textoVentas(items), "Aguardiente Amarillo: 8 botellas · 6 medias; RVC Tradicional: 2 botellas · 3 medias");
});

test("litros de vidrio y tetra van juntos; presentaciones usadas en orden", () => {
  const r = resumirVentas([
    { marca: AA, descripcion: "AGUARDIENTE AMARILLO TETRA 1000 ML 24G", ml: 1000, cantidad: 2 },
    { marca: AA, descripcion: "AGUARDIENTE AMARILLO 1000 24 G VIDRIO", ml: 1000, cantidad: 1 },
    { marca: AA, descripcion: "AGUARDIENTE AMARILLO 1500 24G GARRAFA", ml: 1500, cantidad: 1 },
  ]);
  assert.deepEqual(r, [{ linea: "Aguardiente Amarillo", cantidades: { Litro: 3, Garrafa: 1 } }]);
  assert.deepEqual(presentacionesUsadas(r), ["Litro", "Garrafa"]);
  assert.equal(textoCantidades({ Litro: 3, Garrafa: 1 }), "1 garrafa · 3 litros");
});
