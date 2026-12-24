import assert from "node:assert/strict";
import { test } from "node:test";
import { porTurno, sumarProductos, type FilaPorSolicitar } from "./porSolicitar.ts";

const fila = (x: Partial<FilaPorSolicitar>): FilaPorSolicitar => ({
  turno_id: "t1", inicio: "2026-12-26 14:00:00", fin: "2026-12-26 18:00:00", lugar: "Los Paisas", municipio: "QUIMBAYA",
  marca: "AA", marca_nombre: "Amarillo de Manzanares", uniforme: "AA", presentacion: "Botella", asignado: 1, tipo: "degustacion", ...x,
});

test("suma por marca y presentación sin mezclar medias con botellas ni degustación con obsequios", () => {
  const r = sumarProductos([
    fila({}), fila({ turno_id: "t2", asignado: 2 }), fila({ presentacion: "Media" }),
    fila({ tipo: "obsequio", presentacion: "Coctel", marca: "RVC", marca_nombre: "Ron Viejo de Caldas Tradicional", uniforme: "RVC", asignado: 6 }),
  ]);
  assert.deepEqual(r.map((p) => `${p.cantidad} ${p.unidad} ${p.marca}${p.obsequio ? " (regalo)" : ""}`), [
    "3 botellas Amarillo de Manzanares", "1 media Amarillo de Manzanares", "6 cócteles Daiquirí de ron (regalo)",
  ]);
});

test("agrupa por turno en orden de fecha y omite cantidades en cero", () => {
  const r = porTurno([
    fila({ turno_id: "b", inicio: "2026-12-30 14:00:00" }), fila({ turno_id: "a", asignado: 1 }), fila({ turno_id: "c", asignado: 0 }),
  ]);
  assert.deepEqual(r.map((t) => t.id), ["a", "b"]);
});
