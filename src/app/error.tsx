"use client";

/** Si algo falla en el celular (casi siempre la señal), se explica en español y se puede recargar. */
export default function ErrorPagina() {
  return (
    <main className="mx-auto max-w-md px-5 py-16">
      <div role="alert" className="tarjeta">
        <h1 className="titulo text-xl">No se pudo cargar la página</h1>
        <p className="mt-3 text-sm text-suave">Puede ser por falta de señal. Revisa tus datos o el wifi y toca el botón para intentarlo otra vez.</p>
        <button type="button" onClick={() => window.location.reload()} className="boton mt-5 w-full">Recargar la página</button>
        {/* Recarga completa: después de un error conviene empezar de cero. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="boton-sec mt-2 w-full">Ir al inicio</a>
      </div>
    </main>
  );
}
