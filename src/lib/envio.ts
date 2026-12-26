import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

/**
 * Hace un envío al servidor desde el celular. Si se cae la señal, devuelve un aviso en vez de tumbar la página,
 * para que no se pierda la foto ni lo escrito.
 */
export async function enviarSeguro<T extends { error?: string } | undefined>(envio: () => Promise<T>, avisoSinSenal: string): Promise<T | { error: string }> {
  try {
    return await envio();
  } catch (e) {
    unstable_rethrow(e); // Las redirecciones (por ejemplo, sesión vencida) siguen su curso.
    if (unstable_isUnrecognizedActionError(e)) return { error: "La app se actualizó mientras la tenías abierta. Recarga la página y vuelve a intentarlo." };
    return { error: avisoSinSenal };
  }
}
