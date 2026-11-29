import assert from "node:assert/strict";
import { test } from "node:test";
import { leerVentas, separarPorEstablecimiento } from "./establecimientos.ts";

const formulario = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};

test("punto normal: lee p_<item> e ignora ceros y vacíos", () => {
  assert.deepEqual(leerVentas(formulario([["p_10", "3"], ["p_11", ""], ["p_12", "0"], ["turno", "x"]]), false), {
    items: [{ item: 10, cantidad: 3 }],
    establecimientos: null,
  });
});

test("rechaza cantidades negativas o con decimales", () => {
  assert.ok("error" in leerVentas(formulario([["p_10", "-1"]]), false));
  assert.ok("error" in leerVentas(formulario([["e0_nombre", "Bar"], ["e0_p_10", "1.5"]]), true));
});

test("varios bares: guarda cada bar y suma el total por producto", () => {
  const r = leerVentas(
    formulario([
      ["e0_nombre", " Bar La 14 "],
      ["e0_p_10", "2"],
      ["e0_p_11", "1"],
      ["e1_nombre", "Gastrobar"],
      ["e1_p_10", "5"],
      ["e2_nombre", ""],
    ]),
    true,
  );
  assert.deepEqual(r, {
    items: [{ item: 10, cantidad: 7 }, { item: 11, cantidad: 1 }],
    establecimientos: [
      { nombre: "Bar La 14", items: [{ item: 10, cantidad: 2 }, { item: 11, cantidad: 1 }] },
      { nombre: "Gastrobar", items: [{ item: 10, cantidad: 5 }] },
    ],
  });
});

test("varios bares: un bar activado sin ventas también cuenta", () => {
  assert.deepEqual(leerVentas(formulario([["e0_nombre", "Bar sin ventas"]]), true), {
    items: [],
    establecimientos: [{ nombre: "Bar sin ventas", items: [] }],
  });
});

test("varios bares: exige nombre si hay ventas y al menos un bar", () => {
  assert.ok("error" in leerVentas(formulario([["e0_nombre", ""], ["e0_p_10", "2"]]), true));
  assert.ok("error" in leerVentas(formulario([["e0_nombre", " "]]), true));
});

test("informe: separa por bar los turnos con establecimientos y deja igual los demás", () => {
  const bares = [
    { nombre: "Bar A", items: [{ item: 1, cantidad: 2 }] },
    { nombre: "Bar B", items: [{ item: 1, cantidad: 3 }, { item: 2, cantidad: 1 }] },
  ];
  const r = separarPorEstablecimiento([
    { turno_id: "t1", item: 1, cantidad: 5, lugar: "Mall", establecimientos: bares },
    { turno_id: "t1", item: 2, cantidad: 1, lugar: "Mall", establecimientos: bares },
    { turno_id: "t2", item: 1, cantidad: 4, lugar: "Éxito", establecimientos: null },
  ]);
  assert.deepEqual(r, [
    { turno_id: "t1", item: 1, cantidad: 2, lugar: "Mall", establecimiento: "Bar A" },
    { turno_id: "t1", item: 1, cantidad: 3, lugar: "Mall", establecimiento: "Bar B" },
    { turno_id: "t1", item: 2, cantidad: 1, lugar: "Mall", establecimiento: "Bar B" },
    { turno_id: "t2", item: 1, cantidad: 4, lugar: "Éxito", establecimiento: null },
  ]);
});
