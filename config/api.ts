export const REQUEST_TIMEOUT_MS = 10000;
//Timer para cancelar la petición si se excede el tiempo de espera


//Busca la URL de la API en el orden de prioridad: 1) overrideUrl, 2) EXPO_PUBLIC_API_BASE_URL, 3) API_BASE_URL, 4) cadena vacía
//Util para cambiar el servidor sin romper la aplicación, por ejemplo para pruebas o desarrollo
export function resolveApiBaseUrl(overrideUrl?: string): string {
  const candidate =
    overrideUrl?.trim() ||
    process.env.EXPO_PUBLIC_API_BASE_URL?.trim() ||
    process.env.API_BASE_URL?.trim() ||
    "";

  return candidate.replace(/\/+$/, "");
}