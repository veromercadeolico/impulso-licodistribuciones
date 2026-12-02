"use client";

import { createContext, useContext, useRef, useState, useTransition } from "react";

const Enviando = createContext(false);

/**
 * Formulario de solicitud que se envía sin recargar la página: si algo falta, el aviso aparece arriba
 * y todo lo que se escribió se conserva para corregirlo.
 */
export function FormularioSolicitud({
  accion,
  className,
  children,
}: {
  accion: (datos: FormData) => Promise<{ error: string } | undefined>;
  className?: string;
  children: React.ReactNode;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const avisoRef = useRef<HTMLParagraphElement>(null);

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const boton = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const datos = new FormData(e.currentTarget, boton);
        setAviso(null);
        iniciar(async () => {
          const r = await accion(datos);
          if (r?.error) {
            setAviso(r.error);
            setTimeout(() => avisoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
          }
        });
      }}
    >
      {aviso && (
        <p ref={avisoRef} role="alert" className="rounded-xl bg-error-claro px-4 py-3 text-sm font-medium text-error">
          {aviso} Lo que ya escribiste se conserva: corrige y vuelve a enviar.
        </p>
      )}
      <Enviando.Provider value={enviando}>{children}</Enviando.Provider>
    </form>
  );
}

/** Botón de envío del formulario de solicitud: se bloquea mientras se envía. */
export function BotonSolicitud({ children, className = "boton", name, value }: { children: React.ReactNode; className?: string; name?: string; value?: string }) {
  const enviando = useContext(Enviando);
  return (
    <button name={name} value={value} disabled={enviando} aria-disabled={enviando} className={className}>
      {enviando ? "Enviando…" : children}
    </button>
  );
}
