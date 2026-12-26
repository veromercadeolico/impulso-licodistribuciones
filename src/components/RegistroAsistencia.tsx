"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { registrarAsistencia } from "@/app/(app)/turnos/acciones";
import { enviarSeguro } from "@/lib/envio";

const LADO_MAXIMO = 1280;

export async function comprimir(archivo: File): Promise<string> {
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL("image/jpeg", 0.72);
}

const pedirUbicacion = (opciones: PositionOptions) =>
  new Promise<GeolocationPosition>((ok, mal) => navigator.geolocation.getCurrentPosition(ok, mal, opciones));

export type Ubicacion = { lat: number; lng: number } | null;

export type MotivoSinUbicacion = "sin_soporte" | "permiso" | "no_disponible";

/** Toma la ubicación (primero la precisa y luego la aproximada) y, si no se puede, dice por qué. */
export async function obtenerUbicacion(): Promise<{ ubicacion: Ubicacion; motivo?: MotivoSinUbicacion }> {
  if (!("geolocation" in navigator)) return { ubicacion: null, motivo: "sin_soporte" };
  const intentos: PositionOptions[] = [
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
  ];
  for (const opciones of intentos) {
    try {
      const p = await pedirUbicacion(opciones);
      return { ubicacion: { lat: p.coords.latitude, lng: p.coords.longitude } };
    } catch (e) {
      if ((e as GeolocationPositionError).code === 1) return { ubicacion: null, motivo: "permiso" }; // Permiso negado.
    }
  }
  return { ubicacion: null, motivo: "no_disponible" };
}

/** Igual que obtenerUbicacion, pero solo devuelve la ubicación (null si no se pudo). */
export async function intentarUbicar(): Promise<Ubicacion> {
  return (await obtenerUbicacion()).ubicacion;
}

/** Explicación para la impulsadora cuando el celular no entrega la ubicación. */
export function avisoUbicacion(motivo: MotivoSinUbicacion | undefined, nombre: string): string {
  const pasos = "Si abriste el enlace desde WhatsApp, ábrelo en Chrome o Safari.";
  if (motivo === "permiso") return `Para registrar tu ${nombre} debes permitir la ubicación. Activa la ubicación del celular, dale permiso a la página cuando lo pida y vuelve a tocar "Registrar ${nombre}". ${pasos}`;
  if (motivo === "sin_soporte") return `Este navegador no entrega la ubicación y es obligatoria para registrar tu ${nombre}. ${pasos}`;
  return `No pudimos obtener tu ubicación y es obligatoria para registrar tu ${nombre}. Activa la ubicación (GPS) del celular, sal a un lugar con mejor señal si es necesario y vuelve a intentarlo. ${pasos}`;
}

export function RegistroAsistencia({ turnoId, tipo }: { turnoId: string; tipo: "entrada" | "salida" }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [enviando, iniciar] = useTransition();
  const nombre = tipo === "entrada" ? "entrada" : "salida";

  async function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setMensaje("");
    try {
      setFoto(await comprimir(archivo));
    } catch {
      setMensaje("No se pudo leer la foto. Tómala de nuevo.");
    }
  }

  function enviar() {
    if (!foto) return;
    iniciar(async () => {
      setMensaje("Obteniendo tu ubicación…");
      // La ubicación es opcional: si el celular no la entrega, el registro se hace igual, sin ubicación.
      const { ubicacion } = await obtenerUbicacion();
      setMensaje("Enviando…");
      const r = await enviarSeguro(
        () => registrarAsistencia({
          turnoId,
          tipo,
          fotoBase64: foto.split(",")[1],
          lat: ubicacion?.lat ?? null,
          lng: ubicacion?.lng ?? null,
        }),
        `Tu ${nombre} no se pudo enviar, puede ser por falta de señal. Tu foto sigue aquí: revisa tus datos o el wifi y toca otra vez "Registrar ${nombre}".`,
      );
      if (r.error) {
        setMensaje(r.error);
        // Si el envío anterior sí alcanzó a llegar, al refrescar se ve la hora registrada.
        if (r.error.includes("ya fue registrada")) router.refresh();
        return;
      }
      setMensaje("");
      setFoto(null);
      router.refresh();
    });
  }

  return (
    <div>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        capture="user"
        onChange={elegir}
        className="sr-only"
        aria-label={`Foto de ${nombre}`}
      />
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={`Vista previa de la foto de ${nombre}`} className="mb-3 max-h-64 w-full rounded-lg object-contain" />
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={() => entrada.current?.click()} className={foto ? "boton-sec" : "boton"}>
          {foto ? "Tomar otra foto" : `Tomar foto de ${nombre}`}
        </button>
        {foto && (
          <button type="button" onClick={enviar} disabled={enviando} className="boton">
            {enviando ? "Registrando…" : `Registrar ${nombre}`}
          </button>
        )}
      </div>
      <p aria-live="polite" className="mt-2 text-sm text-error empty:hidden">{mensaje}</p>
    </div>
  );
}
