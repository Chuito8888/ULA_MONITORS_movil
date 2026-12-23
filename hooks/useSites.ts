// Importa los hooks de React necesarios y el tipo compartido para representar errores de llamadas API.
import { useCallback, useEffect, useState } from 'react';
import { ApiHookError } from './useInterventions';
// Utilidades compartidas para resolver la URL base y el tiempo de espera de las peticiones.
import { REQUEST_TIMEOUT_MS, resolveApiBaseUrl } from '../config/api';

// Describe la estructura de un sensor asociado a un centro.
export interface SiteSensor {
  id: string | number;
  site_id?: string | number;
  name?: string;
  sensor_name?: string;
  position?: 'jaula' | 'ponton' | string;
  depth?: number;
  oxygen_min?: number;
  oxygen_max?: number;
  status?: string;
}

// Describe la estructura básica de un centro y permite incluir sus sensores.
export interface Site {
  id: string | number;
  name: string;
  sensors?: SiteSensor[];
}

function leerLista<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (!data || typeof data !== 'object') return [];
  const respuesta = data as { items?: unknown; data?: unknown };
  if (Array.isArray(respuesta.items)) return respuesta.items as T[];
  if (Array.isArray(respuesta.data)) return respuesta.data as T[];
  return [];
}

// Define las opciones que recibe el hook para autenticarse y controlar sus peticiones.
interface UseSitesOptions {
  token: string | null;
  apiBaseUrl?: string;
  autoFetch?: boolean;
}

// Hook principal encargado de cargar el listado de centros y el detalle de uno seleccionado.
export function useSites({ token, apiBaseUrl, autoFetch = true }: UseSitesOptions) {
  // Resuelve la URL base desde el parámetro opcional o variables de entorno.
  const baseUrl = resolveApiBaseUrl(apiBaseUrl);

  // Mantiene el listado completo de centros devuelto por la API.
  const [sites, setSites] = useState<Site[]>([]);
  // Mantiene los sensores disponibles para agruparlos debajo de su centro.
  const [sensors, setSensors] = useState<SiteSensor[]>([]);
  // Mantiene el centro cuyo detalle fue solicitado y permite limpiarlo o reemplazarlo externamente.
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  // Indica si está en curso la carga del listado de centros.
  const [isLoading, setIsLoading] = useState<boolean>(false);
  // Indica si está en curso la carga del listado de sensores.
  const [isLoadingSensors, setIsLoadingSensors] = useState<boolean>(false);
  // Indica si está en curso la carga del detalle de un centro concreto.
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  // Conserva el último error de autenticación, permisos, servidor, red o respuesta desconocida.
  const [error, setError] = useState<ApiHookError | null>(null);
  // Conserva los errores de sensores por separado para no ocultar fallos de centros.
  const [sensorsError, setSensorsError] = useState<ApiHookError | null>(null);

  // Crea una función estable para solicitar todos los centros sin recrearla en cada render.
  const fetchSites = useCallback(async (): Promise<Site[]> => {
    // Limpia errores anteriores y valida configuración y sesión.
    setError(null);

    if (!baseUrl) {
      setError({
        type: 'unknown',
        message: 'No está configurada la URL base de la API. Revisa tu variable de entorno.',
      });
      return [];
    }

    // No se puede consultar la API si no existe una sesión con token.
    if (!token) {
      setError({ type: 'unauthorized', message: 'No hay token de sesión activo.' });
      return [];
    }

    setIsLoading(true);

    // Permite cancelar la petición manualmente cuando vence el tiempo máximo configurado.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      // Envía una petición GET a la ruta de centros usando el token Bearer.
      const response = await fetch(`${baseUrl}/sites`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      // Intenta interpretar el cuerpo como JSON; si no es válido, usa null.
      const data = await response.json().catch(() => null);
      console.log('[SITES]', response.status, JSON.stringify(data));

      // Responde con un error específico según el código HTTP recibido.
      if (!response.ok) {
        const msg = typeof data?.detail === 'string' ? data.detail : null;
        if (response.status === 401) {
          setError({ type: 'unauthorized', status: 401, message: msg ?? 'Token inválido.' });
        } else if (response.status === 403) {
          setError({ type: 'forbidden', status: 403, message: msg ?? 'Sin permisos.' });
        } else if (response.status >= 500) {
          setError({ type: 'server', status: response.status, message: 'Error del servidor.' });
        } else {
          setError({
            type: 'unknown',
            status: response.status,
            message: msg ?? `Error al cargar centros (${response.status}).`,
          });
        }
        return [];
      }

      // Acepta los formatos de lista directa, items o data usados por la API.
      const list = leerLista<Site>(data);

      // Guarda el listado normalizado y lo devuelve a quien llamó a la función.
      setSites(list);
      return list;
    } catch (err: unknown) {
      // Diferencia una cancelación por timeout de un fallo general de red.
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setError({
        type: 'network',
        message: isAbort
          ? 'Tiempo de espera agotado al obtener centros.'
          : 'Error de red al obtener centros.',
      });
      return [];
    } finally {
      // Cancela el temporizador pendiente y finaliza el estado de carga.
      clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }, [baseUrl, token]);

  // Carga el listado de sensores para relacionarlos con el centro correspondiente.
  const fetchSensors = useCallback(async (): Promise<SiteSensor[]> => {
    setSensorsError(null);

    if (!baseUrl) {
      setSensorsError({
        type: 'unknown',
        message: 'No está configurada la URL base de la API. Revisa tu variable de entorno.',
      });
      return [];
    }

    if (!token) {
      setSensorsError({ type: 'unauthorized', message: 'No hay token de sesión activo.' });
      return [];
    }

    setIsLoadingSensors(true);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${baseUrl}/sensors`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const msg = typeof data?.detail === 'string' ? data.detail : null;
        if (response.status === 401) {
          setSensorsError({ type: 'unauthorized', status: 401, message: msg ?? 'Token inválido.' });
        } else if (response.status === 403) {
          setSensorsError({ type: 'forbidden', status: 403, message: msg ?? 'Sin permisos.' });
        } else if (response.status >= 500) {
          setSensorsError({
            type: 'server',
            status: response.status,
            message: 'Error del servidor.',
          });
        } else {
          setSensorsError({
            type: 'unknown',
            status: response.status,
            message: msg ?? `Error al cargar sensores (${response.status}).`,
          });
        }
        return [];
      }

      const list = leerLista<SiteSensor>(data);
      setSensors(list);
      return list;
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      setSensorsError({
        type: 'network',
        message: isAbort
          ? 'Tiempo de espera agotado al obtener sensores.'
          : 'Error de red al obtener sensores.',
      });
      return [];
    } finally {
      clearTimeout(timeoutId);
      setIsLoadingSensors(false);
    }
  }, [baseUrl, token]);

  // Crea una función estable para solicitar los datos completos de un centro por su identificador.
  const fetchSiteDetail = useCallback(
    async (siteId: string | number): Promise<Site | null> => {
      // Limpia el error previo y valida configuración y sesión.
      setError(null);

      if (!baseUrl) {
        setError({
          type: 'unknown',
          message: 'No está configurada la URL base de la API. Revisa tu variable de entorno.',
        });
        return null;
      }

      // Impide obtener detalles si no hay token activo.
      if (!token) {
        setError({ type: 'unauthorized', message: 'No hay token de sesión activo.' });
        return null;
      }

      setIsLoadingDetail(true);

      // Configura el AbortController y el timeout para esta petición específica.
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        // Solicita el centro concreto incorporando el id recibido en la ruta.
        const response = await fetch(`${baseUrl}/sites/${siteId}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          signal: controller.signal,
        });

        // Convierte la respuesta a JSON o devuelve null si no puede hacerlo.
        const data = await response.json().catch(() => null);

        // Clasifica las respuestas HTTP fallidas de detalle.
        if (!response.ok) {
          const msg = typeof data?.detail === 'string' ? data.detail : null;
          if (response.status === 404) {
            setError({ type: 'not_found', status: 404, message: msg ?? 'Centro no encontrado.' });
          } else if (response.status === 401) {
            setError({ type: 'unauthorized', status: 401, message: msg ?? 'Token inválido.' });
          } else {
            setError({
              type: 'unknown',
              status: response.status,
              message: msg ?? `Error al cargar detalle del centro (${response.status}).`,
            });
          }
          return null;
        }

        // Guarda el objeto recibido como centro seleccionado y lo devuelve.
        const siteDetail: Site = data;
        setSelectedSite(siteDetail);
        return siteDetail;
      } catch (err: unknown) {
        // Reporta timeout o fallo de conectividad para la carga de detalle.
        const isAbort = err instanceof Error && err.name === 'AbortError';
        setError({
          type: 'network',
          message: isAbort
            ? 'Tiempo de espera agotado al cargar detalle del centro.'
            : 'Error de red al cargar detalle del centro.',
        });
        return null;
      } finally {
        // Libera el temporizador y desactiva el indicador de carga del detalle.
        clearTimeout(timeoutId);
        setIsLoadingDetail(false);
      }
    },
    // El callback se reconstruye únicamente si cambia la URL resuelta o el token.
    [baseUrl, token]
  );

  // Efecto que realiza automáticamente la carga inicial cuando corresponde.
  useEffect(() => {
    // Solo consulta automáticamente si está habilitado y existe token disponible.
    if (autoFetch && token) {
      fetchSites();
    }
  }, [autoFetch, token, fetchSites]);

  // Expone una función estable para que los componentes puedan limpiar el error actual.
  const clearError = useCallback(() => setError(null), []);

  // Devuelve estados y funciones que el componente consumidor puede utilizar.
  return {
    sites,
    sensors,
    selectedSite,
    setSelectedSite,
    isLoading,
    isLoadingSensors,
    isLoadingDetail,
    error,
    sensorsError,
    fetchSites,
    fetchSensors,
    fetchSiteDetail,
    clearError,
  };
}
