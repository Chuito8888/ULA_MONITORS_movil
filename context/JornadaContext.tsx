import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { resolveApiBaseUrl } from '../config/api';
import { ErrorApi, type ListaApi, pedir, pedirTodas } from '../utils/apiCliente';
import { suscribirJornada } from '../utils/eventosJornada';
import { desdeFechaApi } from '../utils/formato';
import { leerToken } from '../utils/jwt';

// Datos de "Mi jornada" del técnico, sacados de la API real:
// - intervenciones que cerró en la jornada (GET /interventions?status=closed, filtradas por closed_by)
// - intervenciones pendientes (GET /interventions?status=open, total de meta.totalCount)
// - centros y sensores (GET /sites, GET /sensors) para mostrar nombres en vez de ids
// - sensores que registró desde la app (eventos de POST /sensors: la API no guarda quién creó cada sensor)
// Vive sobre las pestañas, así escucha lo que se hace en cualquier pantalla aunque el perfil no esté abierto.

// Lo ocurrido en las últimas 12 horas cuenta como "la jornada" del técnico
export const JORNADA_MS = 12 * 60 * 60 * 1000;

type Id = string | number;

export interface IntervencionCerrada {
  id: Id;
  site_id: Id;
  sensor_id?: Id | null;
  reason?: string | null;
  opened_by?: string | null;
  created_at?: string | null;
  outcome: string | null;
  outcome_notes?: string | null;
  closed_by: string | null;
  closed_at: string | null;
}

export interface SensorRegistrado {
  id: Id;
  site_id: Id;
  sensor_name: string;
  depth: number | null;
  // Momento (ms) en que se registró desde la app
  registradoEn: number;
}

interface Centro {
  id: Id;
  name: string;
}

interface Sensor {
  id: Id;
  sensor_name: string;
}

function masRecienteCerrada(a: IntervencionCerrada, b: IntervencionCerrada): number {
  return desdeFechaApi(b.closed_at ?? '').getTime() - desdeFechaApi(a.closed_at ?? '').getTime();
}

// Convierte la respuesta de POST /sensors en un sensor registrado (si no trae lo mínimo, se ignora)
function aSensorRegistrado(dato: unknown): SensorRegistrado | null {
  if (!dato || typeof dato !== 'object') return null;
  const s = dato as Record<string, unknown>;
  if (s.id === undefined || s.site_id === undefined) return null;
  const nombre =
    typeof s.sensor_name === 'string'
      ? s.sensor_name
      : typeof s.name === 'string'
        ? s.name
        : 'Sensor';
  return {
    id: s.id as Id,
    site_id: s.site_id as Id,
    sensor_name: nombre,
    depth: typeof s.depth === 'number' ? s.depth : null,
    registradoEn: Date.now(),
  };
}

interface JornadaValor {
  // Token de la sesión, para que otras pestañas (ej. Centros) consulten la API
  token: string | null;
  // Llamar cuando la API responde 401: vuelve al login
  expirarSesion: () => void;
  // Nombre de usuario con el que se inició sesión (campo "sub" del token)
  usuario: string | null;
  // Cuándo vence la sesión (campo "exp" del token)
  venceSesion: Date | null;
  cerradas: IntervencionCerrada[];
  sensoresRegistrados: SensorRegistrado[];
  // null mientras no se ha podido consultar
  pendientes: number | null;
  nombreCentro: (siteId: Id) => string;
  nombreSensor: (sensorId: Id | null | undefined) => string | null;
  // true solo durante la primera carga
  cargando: boolean;
  error: string | null;
  actualizado: Date | null;
  recargar: () => Promise<void>;
}

const JornadaContext = createContext<JornadaValor | null>(null);

interface JornadaProviderProps {
  token: string | null;
  // Se llama si la API responde 401 (token vencido o inválido)
  onNoAutorizado?: () => void;
  children: React.ReactNode;
}

export function JornadaProvider({ token, onNoAutorizado, children }: JornadaProviderProps) {
  const baseUrl = resolveApiBaseUrl();
  const contenidoToken = useMemo(() => leerToken(token), [token]);
  const usuario = contenidoToken?.sub ?? null;
  const venceSesion = useMemo(
    () => (contenidoToken?.exp ? new Date(contenidoToken.exp * 1000) : null),
    [contenidoToken]
  );

  const [cerradas, setCerradas] = useState<IntervencionCerrada[]>([]);
  const [sensoresRegistrados, setSensoresRegistrados] = useState<SensorRegistrado[]>([]);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [centros, setCentros] = useState<Centro[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const puedeConsultar = Boolean(token && baseUrl);
  const [cargando, setCargando] = useState<boolean>(puedeConsultar);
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
      const [abiertas, todasCerradas, sitios, todosSensores] = await Promise.all([
        pedir<ListaApi<unknown>>(`${baseUrl}/interventions?status=open&page=1&page_size=1`, token),
        pedirTodas<IntervencionCerrada>(baseUrl, '/interventions?status=closed', token),
        pedirTodas<Centro>(baseUrl, '/sites', token),
        pedirTodas<Sensor>(baseUrl, '/sensors', token),
      ]);
      if (numero !== ultimaPeticion.current) return;

      const desde = Date.now() - JORNADA_MS;
      setCerradas(
        todasCerradas
          .filter(
            (i) =>
              i.closed_by === usuario &&
              i.closed_at &&
              desdeFechaApi(i.closed_at).getTime() >= desde
          )
          .sort(masRecienteCerrada)
      );
      setPendientes(abiertas?.meta?.totalCount ?? abiertas?.data?.length ?? 0);
      setCentros(sitios);
      setSensores(todosSensores);
      setActualizado(new Date());
      setErrorCarga(null);
    } catch (err: unknown) {
      if (numero !== ultimaPeticion.current) return;
      if (err instanceof ErrorApi && err.status === 401) {
        onNoAutorizado?.();
        return;
      }
      setErrorCarga(err instanceof Error ? err.message : 'No se pudo cargar tu jornada.');
    } finally {
      if (numero === ultimaPeticion.current) setCargando(false);
    }
  }, [baseUrl, token, usuario, onNoAutorizado]);

  // La carga la dispara el perfil al abrirse (useFocusEffect); aquí solo se escuchan los eventos

  // escucha lo que el técnico hace en las otras pantallas
  useEffect(() => {
    const dejarCierres = suscribirJornada('intervencionCerrada', () => {
      // Se descuenta al instante y luego se confirma con la API
      setPendientes((prev) => (prev === null ? prev : Math.max(0, prev - 1)));
      recargar();
    });
    const dejarSensores = suscribirJornada('sensorRegistrado', (dato) => {
      const sensor = aSensorRegistrado(dato);
      if (!sensor) return;
      // el perfil agrega el sensor recién creado a la lista.
      setSensoresRegistrados((prev) => [
        sensor,
        ...prev.filter((s) => String(s.id) !== String(sensor.id)),
      ]);
    });
    return () => {
      dejarCierres();
      dejarSensores();
    };
  }, [recargar]);

  const nombreCentro = useMemo(() => {
    const mapa = new Map(centros.map((c) => [String(c.id), c.name]));
    return (siteId: Id) => mapa.get(String(siteId)) ?? `Centro ${siteId}`;
  }, [centros]);

  const nombreSensor = useMemo(() => {
    const mapa = new Map(sensores.map((s) => [String(s.id), s.sensor_name]));
    return (sensorId: Id | null | undefined) =>
      sensorId === null || sensorId === undefined
        ? null
        : (mapa.get(String(sensorId)) ?? `Sensor ${sensorId}`);
  }, [sensores]);

  // Solo cuentan los sensores registrados dentro de la jornada
  // (se toma como referencia la última consulta a la API, que se repite cada minuto con el perfil abierto)
  const sensoresDeJornada = useMemo(() => {
    if (!actualizado) return sensoresRegistrados;
    const desde = actualizado.getTime() - JORNADA_MS;
    return sensoresRegistrados.filter((s) => s.registradoEn >= desde);
  }, [sensoresRegistrados, actualizado]);

  const expirarSesion = useCallback(() => {
    onNoAutorizado?.();
  }, [onNoAutorizado]);

  const valor = useMemo<JornadaValor>(
    () => ({
      token,
      expirarSesion,
      usuario,
      venceSesion,
      cerradas,
      sensoresRegistrados: sensoresDeJornada,
      pendientes,
      nombreCentro,
      nombreSensor,
      cargando,
      error,
      actualizado,
      recargar,
    }),
    [
      token,
      expirarSesion,
      usuario,
      venceSesion,
      cerradas,
      sensoresDeJornada,
      pendientes,
      nombreCentro,
      nombreSensor,
      cargando,
      error,
      actualizado,
      recargar,
    ]
  );

  return <JornadaContext.Provider value={valor}>{children}</JornadaContext.Provider>;
}

export function useJornada(): JornadaValor {
  const valor = useContext(JornadaContext);
  if (!valor) {
    throw new Error('useJornada debe usarse dentro de un JornadaProvider');
  }
  return valor;
}
