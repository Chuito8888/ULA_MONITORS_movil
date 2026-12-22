// Tiempo máximo de espera de cada petición (definido en config/api.ts, 10 s)
import { REQUEST_TIMEOUT_MS } from '../config/api';

// Cliente mínimo para leer la API de ULA Monitors con el token de la sesión
// Los listados vienen paginados: { data: [...], meta: { totalCount, page, pageSize } }

// La API acepta como máximo 100 elementos por página
const POR_PAGINA = 100;
// Tope de páginas por listado (hasta 5.000 elementos), para no quedar en un ciclo infinito si la API falla
const MAX_PAGINAS = 50;

// Forma de un listado paginado de la API. <T> es el tipo de cada elemento (genérico)
// Todo es opcional porque se lee con cuidado por si la respuesta viene incompleta
export interface ListaApi<T> {
  data?: T[];
  meta?: { totalCount?: number };
}

// Error con el código HTTP (0 si no hubo respuesta) y el mensaje para mostrar
// Así las pantallas pueden decidir qué hacer según el código (ej. 401 = volver al login)
export class ErrorApi extends Error {
  status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.status = status;
  }
}

// Hace una petición GET autenticada y devuelve el JSON de la respuesta
// Si algo falla, lanza un ErrorApi con un mensaje en español listo para mostrar
export async function pedir<T>(url: string, token: string): Promise<T> {
  // AbortController permite cancelar el fetch si tarda demasiado
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let respuesta: Response;
  try {
    respuesta = await fetch(url, {
      // El token va en el encabezado Authorization como "Bearer <token>"
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (err: unknown) {
    // fetch solo falla aquí si no hubo respuesta: sin internet, servidor caído o tiempo agotado
    const esTimeout = err instanceof Error && err.name === 'AbortError';
    throw new ErrorApi(
      0,
      esTimeout
        ? 'Tiempo de espera agotado. Revisa tu conexión.'
        : 'No se pudo conectar con la API de ULA Monitors.'
    );
  } finally {
    // Haya respondido o no, ya no hace falta el temporizador
    clearTimeout(timeoutId);
  }

  // Si el cuerpo no es JSON válido, se usa null en vez de lanzar un error
  const datos = await respuesta.json().catch(() => null);
  // respuesta.ok es false para los códigos 4xx y 5xx
  if (!respuesta.ok) {
    // La API (FastAPI) explica el error en "detail"; si no viene como texto, se muestra el código
    const detalle =
      typeof datos?.detail === 'string' ? datos.detail : `Error HTTP ${respuesta.status}`;
    throw new ErrorApi(respuesta.status, detalle);
  }
  return datos as T;
}

// Recorre todas las páginas de un listado y devuelve todos sus elementos
export async function pedirTodas<T>(baseUrl: string, ruta: string, token: string): Promise<T[]> {
  // Si la ruta ya trae parámetros (ej. "?status=closed"), los nuevos se agregan con "&"
  const separador = ruta.includes('?') ? '&' : '?';
  const items: T[] = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina += 1) {
    const r = await pedir<ListaApi<T>>(
      `${baseUrl}${ruta}${separador}page=${pagina}&page_size=${POR_PAGINA}`,
      token
    );
    // Elementos de esta página (lista vacía si no vino "data")
    const lote = r?.data ?? [];
    items.push(...lote);
    // Total de elementos según la API; si no lo informa, se asume que ya están todos
    const total = r?.meta?.totalCount ?? items.length;
    // Se termina si la página vino incompleta (era la última) o si ya se juntaron todos
    if (lote.length < POR_PAGINA || items.length >= total) break;
  }
  return items;
}
