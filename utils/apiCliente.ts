import { REQUEST_TIMEOUT_MS } from '../config/api';

// Cliente mínimo para leer la API de ULA Monitors con el token de la sesión
// Los listados vienen paginados: { data: [...], meta: { totalCount, page, pageSize } }

// La API acepta como máximo 100 elementos por página
const POR_PAGINA = 100;
const MAX_PAGINAS = 50;

export interface ListaApi<T> {
  data?: T[];
  meta?: { totalCount?: number };
}

// Error con el código HTTP (0 si no hubo respuesta) y el mensaje para mostrar
export class ErrorApi extends Error {
  status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.status = status;
  }
}

export async function pedir<T>(url: string, token: string): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (err: unknown) {
    const esTimeout = err instanceof Error && err.name === 'AbortError';
    throw new ErrorApi(
      0,
      esTimeout
        ? 'Tiempo de espera agotado. Revisa tu conexión.'
        : 'No se pudo conectar con la API de ULA Monitors.'
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detalle =
      typeof datos?.detail === 'string' ? datos.detail : `Error HTTP ${respuesta.status}`;
    throw new ErrorApi(respuesta.status, detalle);
  }
  return datos as T;
}

// Recorre todas las páginas de un listado y devuelve todos sus elementos
export async function pedirTodas<T>(baseUrl: string, ruta: string, token: string): Promise<T[]> {
  const separador = ruta.includes('?') ? '&' : '?';
  const items: T[] = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina += 1) {
    const r = await pedir<ListaApi<T>>(
      `${baseUrl}${ruta}${separador}page=${pagina}&page_size=${POR_PAGINA}`,
      token
    );
    const lote = r?.data ?? [];
    items.push(...lote);
    const total = r?.meta?.totalCount ?? items.length;
    if (lote.length < POR_PAGINA || items.length >= total) break;
  }
  return items;
}
