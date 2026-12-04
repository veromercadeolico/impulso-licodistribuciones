"use client";

import { useState } from "react";
import { PRESENTACIONES } from "@/lib/formato";
import { presentacionesDe } from "@/lib/reglas";

/** Selectores de marca y presentación para asignar degustación: si la marca es Cheers no aparece "Media". */
export function MarcaYPresentacion({ marcas, marcaInicial }: { marcas: { codigo: string; nombre: string }[]; marcaInicial: string }) {
  const [marca, setMarca] = useState(marcaInicial);
  return (
    <>
      <select name="marca" value={marca} onChange={(e) => setMarca(e.target.value)} aria-label="Marca" className="campo">
        {marcas.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
      </select>
      <select key={marca} name="presentacion" aria-label="Presentación" className="campo">
        {presentacionesDe(marca, PRESENTACIONES).map((p) => <option key={p}>{p}</option>)}
      </select>
    </>
  );
}
