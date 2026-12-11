import assert from "node:assert/strict";
import { test } from "node:test";
import { quincenaDe, turnosPorDia } from "./quincena.ts";

test("quincena: 1Q del 1 al 15 y 2Q hasta el último día del mes", () => {
  assert.deepEqual(quincenaDe("2026-12-11 10:54"), { desde: "2026-12-01", hasta: "2026-12-15", nombre: "1Q dic", dias: "1 al 15 de dic" });
  assert.equal(quincenaDe("2026-02-20").hasta, "2026-02-28");
  assert.equal(quincenaDe("2026-11-16").dias, "16 al 30 de nov");
});

test("turnos por día como en la nómina", () => {
  const r = turnosPorDia(
    [
      { inicio: "2026-12-04 15:00:00", fin: "2026-12-04 19:00:00" },
      { inicio: "2026-12-04 21:00:00", fin: "2026-12-05 00:30:00" },
      { inicio: "2026-12-12 13:00:00", fin: "2026-12-12 22:30:00" },
      { inicio: "2026-12-07 20:00:00", fin: "2026-12-08 00:00:00" },
    ],
    [
      { entrada: "2026-12-07 08:10:00", salida: "2026-12-07 18:00:00" },
      { entrada: "2026-12-09 08:00:00", salida: "2026-12-09 21:15:00" },
    ],
  );
  assert.deepEqual(r.map((d) => [d.fecha, d.turnos]), [
    ["2026-12-04", 2], // tarde 4 h + Consumo 3 h 30
    ["2026-12-07", 2.2], // mercadeo + 1 turno de impulso
    ["2026-12-09", 2], // bodega hasta las 9 PM o después
    ["2026-12-12", 2.5], // evento de 9 h 30
  ]);
});
