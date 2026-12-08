import { useCallback, useEffect, useState } from "react";
//Hook para manejar la lógica de las intervenciones abiertas y el cierre de intervenciones

//Conexión con la API y tiempo de espera para las solicitudes
const API_BASE_URL = "https://ulamonitors-uat-back.grye.org";
const REQUEST_TIMEOUT_MS = 10000;

//Resultados posibles al cerrar una intervención
export type InterventionOutcome =
    | "back_online"
    | "replaced"
    | "reconfigured"
    | "no_fault_found";

//Estructura de una intervención abierta
export interface Intervention {
    id: string | number;
    site_id?: string | number;
    site_name?: string;
    sensor_id?: string | number | null;
    sensor_name?: string | null;
    reason?: string;
    status?: string;
    opened_by?: string;
    opened_at?: string;
    closed_by?: string | null;
    closed_at?: string | null;
    outcome?: InterventionOutcome | null;
    notes?: string | null;
}

//Payload para cerrar una intervención
export interface CloseInterventionPayload {
    outcome: InterventionOutcome;
    notes?: string;
}

//Tipos de errores que pueden ocurrir al interactuar con la API de intervenciones
export interface ApiHookError {
    type:
    | "validation"
    | "unauthorized"
    | "forbidden"
    | "conflict"
    | "not_found"
    | "network"
    | "server"
    | "unknown";
    message: string;
    status?: number;
}

//Opciones para el hook useInterventions
interface UseInterventionsOptions {
    token: string | null;
    apiBaseUrl?: string;
    autoFetch?: boolean;
}

//Mapea los errores HTTP a los tipos de errores definidos en ApiHookError
function mapHttpError(status: number, detail: unknown): ApiHookError {
    const msg = typeof detail === "string" ? detail : null;
    //Error 401 indica que el token de sesión es inválido o ha expirado
    if (status === 401) {
        return { type: "unauthorized", status, message: msg ?? "Sesión expirada o token inválido." };
    }
    //Error 403 indica que el token de sesión no tiene los permisos necesarios (scope) para realizar la acción
    if (status === 403) {
        return { type: "forbidden", status, message: msg ?? "Se requiere scope field para esta acción." };
    }
    //Error 404 indica que la intervención no fue encontrada
    if (status === 404) {
        return { type: "not_found", status, message: msg ?? "Intervención no encontrada." };
    }
    //Error 409 indica que la intervención ya fue cerrada
    if (status === 409) {
        return { type: "conflict", status, message: msg ?? "La intervención ya fue cerrada." };
    }
    //Error 400 o 422 indica que los datos enviados para cerrar la intervención son inválidos
    if (status === 400 || status === 422) {
        return { type: "validation", status, message: msg ?? "Datos de cierre inválidos." };
    }
    //Error 500 o superior indica un error interno del servidor de ULA Monitors
    if (status >= 500) {
        return { type: "server", status, message: "Error interno del servidor de ULA Monitors." };
    }
    //Cualquier otro error se considera desconocido
    return { type: "unknown", status, message: msg ?? `Error HTTP ${status}.` };
}

// Hook principal que administra el listado de intervenciones y su cierre
export function useInterventions({
    token,
    apiBaseUrl = API_BASE_URL,
    autoFetch = true,
}: UseInterventionsOptions) {
    // Guarda las intervenciones obtenidas desde el servidor
    const [interventions, setInterventions] = useState<Intervention[]>([]);
    // Conserva el sitio seleccionado para filtrar las intervenciones
    const [selectedSiteId, setSelectedSiteId] = useState<string | number | null>(null);
    // Indica si se están consultando las intervenciones
    const [isLoading, setIsLoading] = useState<boolean>(false);
    // Indica si actualmente se está cerrando una intervención
    const [isClosing, setIsClosing] = useState<boolean>(false);
    // Conserva el último error ocurrido en las operaciones del hook
    const [error, setError] = useState<ApiHookError | null>(null);

    // Obtiene las intervenciones abiertas y permite filtrarlas por sitio
    const fetchOpenInterventions = useCallback(
        async (siteIdFilter?: string | number | null): Promise<Intervention[]> => {
            // No realiza la consulta si no existe un token de autenticación
            if (!token) {
                setError({ type: "unauthorized", message: "No hay token de sesión activo." });
                return [];
            }

            // Limpia errores anteriores y activa el estado de carga
            setError(null);
            setIsLoading(true);
            // Permite cancelar la solicitud si supera el tiempo máximo definido
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

            // Usa el filtro recibido o el sitio almacenado en el estado
            const activeSiteId = siteIdFilter !== undefined ? siteIdFilter : selectedSiteId;

            try {
                // Construye los parámetros de consulta para solicitar solo intervenciones abiertas
                const params = new URLSearchParams({ status: "open" });
                if (activeSiteId !== null && activeSiteId !== "") {
                    params.append("site_id", String(activeSiteId));
                }

                // Envía la solicitud GET autenticada al endpoint de intervenciones
                const response = await fetch(`${apiBaseUrl}/interventions?${params.toString()}`, {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: "application/json",
                    },
                    signal: controller.signal,
                });

                // Intenta leer la respuesta JSON sin detener el flujo si no es JSON válido
                const data = await response.json().catch(() => null);

                // Convierte las respuestas HTTP con error en un error conocido del hook
                if (!response.ok) {
                    const mapped = mapHttpError(response.status, data?.detail);
                    setError(mapped);
                    return [];
                }

                // Extrae el arreglo de intervenciones según el formato devuelto por la API
                const list: Intervention[] = Array.isArray(data)
                    ? data
                    : Array.isArray(data?.items)
                        ? data.items
                        : [];

                // Respaldo de filtro en cliente si el backend ignora el parámetro site_id
                const filtered =
                    activeSiteId !== null && activeSiteId !== ""
                        ? list.filter((item) => String(item.site_id) === String(activeSiteId))
                        : list;

                // Actualiza el listado y devuelve las intervenciones filtradas
                setInterventions(filtered);
                return filtered;
            } catch (err: unknown) {
                // Detecta si la solicitud terminó por el timeout de la aplicación
                const isAbort = err instanceof Error && err.name === "AbortError";
                setError({
                    type: "network",
                    message: isAbort
                        ? "Tiempo de espera agotado al cargar intervenciones."
                        : "Error de red al consultar intervenciones.",
                });
                return [];
            } finally {
                // Cancela el timeout pendiente y finaliza el estado de carga
                clearTimeout(timeoutId);
                setIsLoading(false);
            }
        },
        // Dependencias que hacen que la función se recree cuando cambien
        [apiBaseUrl, selectedSiteId, token]
    );

    // Actualiza el sitio seleccionado usado por el listado y la consulta automática
    const setSiteFilter = useCallback(
        (siteId: string | number | null) => {
            setSelectedSiteId(siteId);
        },
        []
    );

    // Envía al servidor el resultado y las notas para cerrar una intervención
    const closeIntervention = useCallback(
        async (
            interventionId: string | number,
            payload: CloseInterventionPayload
        ): Promise<boolean> => {
            // Rechaza el cierre si no existe una sesión autenticada
            if (!token) {
                setError({ type: "unauthorized", message: "No hay token de sesión activo." });
                return false;
            }

            // Valida que el usuario haya seleccionado el resultado del cierre
            if (!payload.outcome) {
                setError({ type: "validation", message: "Debes seleccionar un resultado (outcome)." });
                return false;
            }

            // Limpia errores anteriores y muestra que la operación de cierre está activa
            setError(null);
            setIsClosing(true);
            // Crea un controlador para cancelar la solicitud cuando expire el timeout
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

            try {
                // Construye el cuerpo que se enviará para actualizar la intervención
                const body: Record<string, unknown> = {
                    outcome: payload.outcome,
                };
                // Agrega las notas solo si contienen texto, eliminando espacios externos
                if (payload.notes && payload.notes.trim().length > 0) {
                    body.notes = payload.notes.trim();
                }

                // Envía una solicitud PATCH al endpoint de la intervención seleccionada
                const response = await fetch(`${apiBaseUrl}/interventions/${interventionId}`, {
                    method: "PATCH",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                        Accept: "application/json",
                    },
                    body: JSON.stringify(body),
                    signal: controller.signal,
                });

                // Lee la respuesta JSON para obtener detalles adicionales del resultado
                const data = await response.json().catch(() => null);

                // Registra el error HTTP correspondiente y conserva el resultado como fallido
                if (!response.ok) {
                    const mapped = mapHttpError(response.status, data?.detail);
                    setError(mapped);
                    return false;
                }

                // Elimina de la interfaz la intervención que ya fue cerrada
                setInterventions((prev) =>
                    prev.filter((item) => String(item.id) !== String(interventionId))
                );
                return true;
            } catch (err: unknown) {
                // Diferencia un timeout de otro tipo de error de red
                const isAbort = err instanceof Error && err.name === "AbortError";
                setError({
                    type: "network",
                    message: isAbort
                        ? "Tiempo de espera agotado al cerrar la intervención."
                        : "Error de red al cerrar la intervención.",
                });
                return false;
            } finally {
                // Cancela el timeout pendiente y finaliza el estado de cierre
                clearTimeout(timeoutId);
                setIsClosing(false);
            }
        },
        // Dependencias usadas por la operación de cierre
        [apiBaseUrl, token]
    );

    // Ejecuta la consulta automática al iniciar o cuando cambie el filtro o el token
    useEffect(() => {
        if (autoFetch && token) {
            fetchOpenInterventions(selectedSiteId);
        }
    }, [autoFetch, token, selectedSiteId, fetchOpenInterventions]);

    // Permite a los componentes consumidores limpiar manualmente el error actual
    const clearError = useCallback(() => setError(null), []);

    // Devuelve el estado y las funciones disponibles para administrar las intervenciones
    return {
        interventions,
        selectedSiteId,
        setSiteFilter,
        isLoading,
        isClosing,
        error,
        fetchOpenInterventions,
        closeIntervention,
        clearError,
    };
}