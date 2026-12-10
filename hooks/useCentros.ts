import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolveApiBaseUrl } from '../config/api';
import { useJornada } from '../context/JornadaContext';
import { ErrorApi, pedirTodas } from '../utils/apiCliente';
import { suscribirJornada } from '../utils/eventosJornada';
import { contarEstados, porCriticidad, type Sensor } from '../utils/sensores';

// Datos de la pestaña Centros, sacados de la API real:
// GET /sites (centros), GET /sensors (sensores de todos los centros) y
// GET /interventions?status=open (pendientes). Se cruzan en el teléfono por site_id.

type Id = number | string;

export interface Centro {
  id: Id;
  code?: string | null;
  name: string;
  area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  active: boolean;
}

export interface IntervencionAbierta {
  id: Id;
  site_id: Id;
  sensor_id?: Id | null;
  reason?: string | null;
  opened_by?: string | null;
  created_at?: string | null;
}

export interface ResumenCentro {
  centro: Centro;
  // Ordenados del más crítico al que funciona bien
  sensores: Sensor[];
  // Intervenciones abiertas del centro, de la más antigua a la más reciente
  pendientes: IntervencionAbierta[];
  // Sensores fuera de rango o sin transmitir
  problemas: number;
}

function porAntiguedad(a: IntervencionAbierta, b: IntervencionAbierta): number {
  return (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

export function useCentros() {
  const { token, expirarSesion } = useJornada();
  const baseUrl = resolveApiBaseUrl();

  const [centros, setCentros] = useState<Centro[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [abiertas, setAbiertas] = useState<IntervencionAbierta[]>([]);
  const [cargando, setCargando] = useState<boolean>(Boolean(token && baseUrl));
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const error = baseUrl
    ? errorCarga
    : 'No está configurada la URL base de la API. Revisa tu archivo .env.';

  // Si se piden varias recargas seguidas, solo se aplica la respuesta de la última
  const ultimaPeticion = useRef(0);

  const recargar = useCallback(async () => {
    if (!token || !baseUrl) return;
    const numero = ++ultimaPeticion.current;
    try {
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
      if (err instanceof ErrorApi && err.status === 401) {
        expirarSesion();
        return;
      }
      setErrorCarga(err instanceof Error ? err.message : 'No se pudieron cargar los centros.');
    } finally {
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
    return () => {
      dejarCierres();
      dejarSensores();
    };
  }, [recargar]);

  // Cada centro con sus sensores y pendientes, del que tiene más intervenciones abiertas al que tiene menos
  const resumen = useMemo<ResumenCentro[]>(() => {
    return centros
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
      .sort(
        (a, b) =>
          b.pendientes.length - a.pendientes.length ||
          b.problemas - a.problemas ||
          a.centro.name.localeCompare(b.centro.name)
      );
  }, [centros, sensores, abiertas]);

  return { resumen, cargando, error, actualizado, recargar };
}
