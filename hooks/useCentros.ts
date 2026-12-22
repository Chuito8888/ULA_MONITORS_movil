import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveApiBaseUrl } from '../config/api';
import { useJornada } from '../context/JornadaContext';
import { ErrorApi, pedirTodas } from '../utils/apiCliente';
import { suscribirJornada } from '../utils/eventosJornada';
import { contarEstados, porCriticidad, type Sensor } from '../utils/sensores';

// Datos de la pestaña Centros, sacados de la API real:
// GET /sites (centros), GET /sensors (sensores de todos los centros) y
// GET /interventions?status=open (pendientes). Se cruzan en el teléfono por site_id.

// Los ids pueden venir como número o como texto según el endpoint,
// por eso al compararlos siempre se usa String(...)
type Id = number | string;

// Centro tal como lo entrega GET /sites
export interface Centro {
  id: Id;
  code?: string | null;
  name: string;
  area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  active: boolean;
}

// Intervención abierta tal como la entrega GET /interventions?status=open
export interface IntervencionAbierta {
  id: Id;
  site_id: Id;
  sensor_id?: Id | null;
  reason?: string | null;
  opened_by?: string | null;
  created_at?: string | null;
}

// Lo que la pantalla necesita por cada centro: el centro, sus sensores,
// sus pendientes y cuántos sensores tienen problemas
export interface ResumenCentro {
  centro: Centro;
  // Ordenados del más crítico al que funciona bien
  sensores: Sensor[];
  // Intervenciones abiertas del centro, de la más antigua a la más reciente
  pendientes: IntervencionAbierta[];
  // Sensores fuera de rango o sin transmitir
  problemas: number;
}

// Orden de más antigua a más nueva. created_at viene como texto ISO,
// así que comparar con localeCompare ordena bien por fecha
function porAntiguedad(a: IntervencionAbierta, b: IntervencionAbierta): number {
  return (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

// Hook de la pestaña Centros. Carga los centros, sus sensores y las intervenciones
// abiertas, y devuelve la lista ya ordenada (más pendientes primero).
// Se vuelve a consultar cuando el perfil avisa de un cambio, y la pantalla
// puede pedir una recarga manual con recargar().
export function useCentros() {
  const { token, expirarSesion } = useJornada();
  const baseUrl = resolveApiBaseUrl();

  const [centros, setCentros] = useState<Centro[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [abiertas, setAbiertas] = useState<IntervencionAbierta[]>([]);
  // Empieza cargando solo si hay sesión y URL; sin ellas no se puede consultar nada
  const [cargando, setCargando] = useState<boolean>(Boolean(token && baseUrl));
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  // Si falta la URL en el .env, el error se muestra aquí y no se hace ninguna petición
  const error = baseUrl
    ? errorCarga
    : 'No está configurada la URL base de la API. Revisa tu archivo .env.';

  // Si se piden varias recargas seguidas, solo se aplica la respuesta de la última
  const ultimaPeticion = useRef(0);

  const recargar = useCallback(async () => {
    if (!token || !baseUrl) return;
    // Cada recarga toma un número nuevo; las respuestas viejas que lleguen tarde se descartan
    const numero = ++ultimaPeticion.current;
    try {
      // Las tres listas se piden en paralelo; cada una trae todas sus páginas
      const [sitios, todos, pendientes] = await Promise.all([
        pedirTodas<Centro>(baseUrl, '/sites', token),
        pedirTodas<Sensor>(baseUrl, '/sensors', token),
        pedirTodas<IntervencionAbierta>(baseUrl, '/interventions?status=open', token),
      ]);
      if (numero !== ultimaPeticion.current) return;
      setCentros(sitios);
      setSensores(todos);
      setAbiertas(pendientes);
      setActualizado(new Date());
      setErrorCarga(null);
    } catch (err: unknown) {
      if (numero !== ultimaPeticion.current) return;
      // Sesión vencida (401): se cierra la sesión en vez de mostrar un error en la pantalla
      if (err instanceof ErrorApi && err.status === 401) {
        expirarSesion();
        return;
      }
      setErrorCarga(err instanceof Error ? err.message : 'No se pudieron cargar los centros.');
    } finally {
      // Solo la última recarga apaga el indicador de carga
      if (numero === ultimaPeticion.current) setCargando(false);
    }
  }, [baseUrl, token, expirarSesion]);

  // Si en otra pestaña se cierra una intervención o se registra un sensor, se vuelve a consultar
  useEffect(() => {
    const dejarCierres = suscribirJornada('intervencionCerrada', () => {
      recargar();
    });
    const dejarSensores = suscribirJornada('sensorRegistrado', () => {
      recargar();
    });
    // Al desmontar la pantalla se deja de escuchar, para no recargar en segundo plano
    return () => {
      dejarCierres();
      dejarSensores();
    };
  }, [recargar]);

  // Cada centro con sus sensores y pendientes, del que tiene más intervenciones abiertas al que tiene menos.
  // Los sensores y pendientes se cruzan con cada centro por site_id.
  const resumen = useMemo<ResumenCentro[]>(() => {
    return (
      centros
        .map((centro) => {
          const propios = sensores
            .filter((s) => String(s.site_id) === String(centro.id))
            .sort(porCriticidad);
          const { fuera, sinDatos } = contarEstados(propios);
          return {
            centro,
            sensores: propios,
            pendientes: abiertas
              .filter((i) => String(i.site_id) === String(centro.id))
              .sort(porAntiguedad),
            problemas: fuera + sinDatos,
          };
        })
        // Desempate: más pendientes primero; si empatan, más sensores con problemas; y por nombre
        .sort(
          (a, b) =>
            b.pendientes.length - a.pendientes.length ||
            b.problemas - a.problemas ||
            a.centro.name.localeCompare(b.centro.name)
        )
    );
  }, [centros, sensores, abiertas]);

  // resumen alimenta la lista; cargando y error controlan qué se muestra;
  // actualizado dice cuándo se consultó por última vez; recargar sirve para el pull-to-refresh
  return { resumen, cargando, error, actualizado, recargar };
}
