import assert from "node:assert/strict";
import { test } from "node:test";
import { esNoche, ocupaNoche } from "./franjas.ts";

test("un turno de tarde normal no ocupa la noche", () => {
  assert.equal(esNoche("2026-12-12 15:30:00"), false);
  assert.equal(ocupaNoche({ inicio: "2026-12-12 15:30:00", fin: "2026-12-12 19:30:00" }), false);
  assert.equal(ocupaNoche({ inicio: "2026-12-12 14:00:00", fin: "2026-12-12 19:00:00" }), false);
});

test("un evento largo de tarde que termina después de las 8 PM ocupa también la noche", () => {
  assert.equal(ocupaNoche({ inicio: "2026-12-12 13:00:00", fin: "2026-12-12 22:30:00" }), true);
  assert.equal(ocupaNoche({ inicio: "2026-12-12 14:00:00", fin: "2026-12-13 00:30:00" }), true);
});

test("los turnos que empiezan en la noche son de noche", () => {
  assert.equal(esNoche("2026-12-12 21:00:00"), true);
  assert.equal(ocupaNoche({ inicio: "2026-12-12 19:00:00", fin: "2026-12-12 23:00:00" }), true);
});
