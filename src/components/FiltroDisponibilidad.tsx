"use client";

// Herramientas de la pantalla de disponibilidad: buscador de impulsadoras y botones por fila.
// Trabajan sobre las casillas del formulario sin recargar la página; los cambios se guardan
// con "Guardar disponibilidad" como siempre.

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Filas visibles del formulario (las que no oculta el buscador). */
function filasVisibles(formulario: string) {
  return Array.from(document.querySelectorAll<HTMLTableRowElement>(`#${formulario} tr[data-buscar]`)).filter(
    (f) => !f.hidden,
  );
}

export function BuscadorImpulsadoras({ formulario }: { formulario: string }) {
  function filtrar(texto: string) {
    const buscado = normalizar(texto);
    document.querySelectorAll<HTMLTableRowElement>(`#${formulario} tr[data-buscar]`).forEach((fila) => {
      fila.hidden = buscado !== "" && !normalizar(fila.dataset.buscar ?? "").includes(buscado);
    });
  }
  return (
    <input
      type="search"
      placeholder="Buscar impulsadora o municipio"
      aria-label="Buscar impulsadora o municipio"
      onChange={(e) => filtrar(e.target.value)}
      className="campo max-w-xs"
    />
  );
}

/** "Marcar todas" y "Limpiar": solo tocan las impulsadoras que se ven (respetan el buscador). */
export function MarcarVisibles({ formulario }: { formulario: string }) {
  function marcar(valor: boolean) {
    filasVisibles(formulario).forEach((fila) =>
      fila.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((c) => (c.checked = valor)),
    );
  }
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => marcar(true)} className="boton-sec">Marcar todas</button>
      <button type="button" onClick={() => marcar(false)} className="boton-sec">Limpiar</button>
    </div>
  );
}

/** Botones de una fila: marcar o quitar toda la semana de una impulsadora. */
export function BotonesFila({ fila }: { fila: string }) {
  function marcar(valor: boolean) {
    document
      .querySelectorAll<HTMLInputElement>(`tr[data-fila="${fila}"] input[type=checkbox]`)
      .forEach((c) => (c.checked = valor));
  }
  return (
    <span className="mt-1 flex gap-3 text-xs font-semibold">
      <button type="button" onClick={() => marcar(true)} className="cursor-pointer text-marca underline">
        Marcar semana
      </button>
      <button type="button" onClick={() => marcar(false)} className="cursor-pointer text-tinta underline">
        Quitar semana
      </button>
    </span>
  );
}
