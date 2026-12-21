// Hooks de React para mantener el estado y memorizar la función de registro.
import { useCallback, useState } from 'react';
// Tipos compartidos para representar errores de API y sensores del sitio.
import { ApiHookError } from './useInterventions';
import { SiteSensor } from './useSites';
// Utilidades compartidas para resolver la URL base y el tiempo de espera.
import { REQUEST_TIMEOUT_MS, resolveApiBaseUrl } from '../config/api';
// Aviso al perfil cuando se registra un sensor.
import { emitirJornada } from '../utils/eventosJornada';

// Ubicaciones admitidas para un sensor.
export type SensorPosition = 'jaula' | 'ponton';

// Datos requeridos para crear un sensor en la API.
export interface CreateSensorInput {
  site_id: string | number;
  sensor_name: string;
  position: SensorPosition;
  depth: number;
  oxygen_min: number;
  oxygen_max: number;
}

const CAMPOS_SENSOR: Record<string, string> = {
  site_id: 'Centro',
  name: 'Nombre',
  sensor_name: 'Nombre',
  position: 'Ubicación',
  depth: 'Profundidad',
  oxygen_min: 'Oxígeno mínimo',
  oxygen_max: 'Oxígeno máximo',
};

function describirDetalleApi(detail: unknown): string | null {
  if (typeof detail === 'string') return detail.trim() || null;
  if (!Array.isArray(detail)) return null;

  const errores = detail.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const error = item as { loc?: unknown; msg?: unknown };
    if (typeof error.msg !== 'string' || !error.msg.trim()) return [];

    const ubicacion = Array.isArray(error.loc)
      ? error.loc.filter((parte): parte is string => typeof parte === 'string' && parte !== 'body')
      : [];
    const campo =
      ubicacion.length > 0
        ? (CAMPOS_SENSOR[ubicacion[ubicacion.length - 1]] ?? ubicacion.join('.'))
        : '';
    return [`${campo ? `${campo}: ` : ''}${error.msg.trim()}`];
  });

  return errores.length > 0 ? errores.join('\n') : null;
}

// Configuración que recibe el hook: token obligatorio y URL opcional.
interface UseSensorsOptions {
  token: string | null;
  apiBaseUrl?: string;
}

// Proporciona el estado y las acciones para registrar sensores.
export function useSensors({ token, apiBaseUrl }: UseSensorsOptions) {
  // Resuelve la URL base desde las opciones o variables de entorno.
  const baseUrl = resolveApiBaseUrl(apiBaseUrl);

  // Sensor devuelto por la API después de un registro correcto.
  const [createdSensor, setCreatedSensor] = useState<SiteSensor | null>(null);
  // Indica si hay una petición de registro en curso.
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  // Almacena el último error de validación o de comunicación con la API.
  const [error, setError] = useState<ApiHookError | null>(null);

  // Comprueba los datos, envía el alta del sensor y actualiza el estado.
  const registerSensor = useCallback(
    async (input: CreateSensorInput): Promise<SiteSensor | null> => {
      // Limpia errores anteriores antes de validar y enviar.
      setError(null);

      // Verifica que exista una URL base configurada antes de consultar la API.
      if (!baseUrl) {
        setError({
          type: 'unknown',
          message: 'No está configurada la URL base de la API. Revisa tu variable de entorno.',
        });
        return null;
      }

      // Sin credenciales no se puede realizar la petición autenticada.
      if (!token) {
        setError({ type: 'unauthorized', message: 'No hay token de sesión activo.' });
        return null;
      }

      if (input.site_id === '' || input.site_id === null || input.site_id === undefined) {
        setError({ type: 'validation', message: 'Selecciona un centro para el sensor.' });
        return null;
      }

      // Elimina espacios externos y evita registrar nombres vacíos.
      const cleanName = input.sensor_name.trim();
      if (!cleanName) {
        setError({ type: 'validation', message: 'El nombre del sensor es obligatorio.' });
        return null;
      }

      // Verifica que la ubicación pertenezca a las opciones permitidas.
      if (input.position !== 'jaula' && input.position !== 'ponton') {
        setError({
          type: 'validation',
          message: 'La posición debe ser "jaula" o "ponton".',
        });
        return null;
      }

      // La profundidad debe ser numérica y no negativa.
      if (!Number.isFinite(input.depth) || input.depth < 0) {
        setError({
          type: 'validation',
          message: 'La profundidad debe ser un número válido igual o mayor que 0 m.',
        });
        return null;
      }

      if (!Number.isFinite(input.oxygen_min)) {
        setError({ type: 'validation', message: 'El oxígeno mínimo debe ser un número válido.' });
        return null;
      }

      if (!Number.isFinite(input.oxygen_max)) {
        setError({ type: 'validation', message: 'El oxígeno máximo debe ser un número válido.' });
        return null;
      }

      if (input.oxygen_min >= input.oxygen_max) {
        setError({
          type: 'validation',
          message: 'El oxígeno mínimo debe ser menor que el oxígeno máximo.',
        });
        return null;
      }

      // Marca el inicio del envío tras pasar las validaciones.
      setIsSubmitting(true);
      // Permite cancelar la petición si excede el tiempo límite.
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        // Envía los datos validados al endpoint de creación de sensores.
        const response = await fetch(`${baseUrl}/sensors`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            site_id: input.site_id,
            sensor_name: cleanName,
            position: input.position,
            depth: input.depth,
            oxygen_min: input.oxygen_min,
            oxygen_max: input.oxygen_max,
          }),
          signal: controller.signal,
        });

        // Intenta leer la respuesta JSON; si no es JSON, continúa con null.
        const data = await response.json().catch(() => null);

        // Traduce los códigos HTTP a errores comprensibles para la interfaz.
        if (!response.ok) {
          const msg = describirDetalleApi(data?.detail);
          if (response.status === 401) {
            setError({ type: 'unauthorized', status: 401, message: msg ?? 'Token inválido.' });
          } else if (response.status === 403) {
            setError({
              type: 'forbidden',
              status: 403,
              message: msg ?? 'Se requiere scope field para registrar sensores.',
            });
          } else if (response.status === 400 || response.status === 422) {
            setError({
              type: 'validation',
              status: response.status,
              message: msg ?? 'Rango de oxígeno o datos del sensor inválidos.',
            });
          } else if (response.status >= 500) {
            setError({ type: 'server', status: response.status, message: 'Error del servidor.' });
          } else {
            setError({
              type: 'unknown',
              status: response.status,
              message: msg ?? `Error al registrar sensor (${response.status}).`,
            });
          }
          return null;
        }

        // Guarda y devuelve el sensor creado cuando la API responde correctamente.
        setCreatedSensor(data);
        // Avisa al perfil para que "Mi jornada" sume el sensor al instante
        emitirJornada('sensorRegistrado', data);
        return data;
      } catch (err: unknown) {
        // Diferencia el vencimiento del tiempo límite de otros errores de red.
        const isAbort = err instanceof Error && err.name === 'AbortError';
        setError({
          type: 'network',
          message: isAbort
            ? 'Tiempo de espera agotado al registrar el sensor.'
            : 'Error de red al registrar el sensor.',
        });
        return null;
      } finally {
        // Siempre libera el temporizador y restablece el indicador de envío.
        clearTimeout(timeoutId);
        setIsSubmitting(false);
      }
    },
    // Recrea la función solo si cambian la URL resuelta o el token.
    [baseUrl, token]
  );

  // Permite a quien usa el hook borrar el error mostrado actualmente.
  const clearError = useCallback(() => setError(null), []);

  // Expone el estado y las acciones del hook al componente consumidor.
  return {
    createdSensor,
    isSubmitting,
    error,
    registerSensor,
    clearError,
  };
}
