import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { REQUEST_TIMEOUT_MS, resolveApiBaseUrl } from '../config/api';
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
// La API acepta como máximo 100 elementos por página
const POR_PAGINA = 100;
const MAX_PAGINAS = 50;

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

// Formato de los listados de la API: { data: [...], meta: { totalCount, page, pageSize } }
interface ListaApi<T> {
  data?: T[];
  meta?: { totalCount?: number };
}

class ErrorApi extends Error {
  status: number;
  constructor(status: number, mensaje: string) {
    super(mensaje);
    this.status = status;
  }
}

async function pedir<T>(url: string, token: string): Promise<T> {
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
        ? 'Tiempo de espera agotado al cargar tu jornada.'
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

// Recorre todas las páginas de un listado
async function pedirTodas<T>(baseUrl: string, ruta: string, token: string): Promise<T[]> {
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

  // Escucha lo que el técnico hace en las otras pantallas
  useEffect(() => {
    const dejarCierres = suscribirJornada('intervencionCerrada', () => {
      // Se descuenta al instante y luego se confirma con la API
      setPendientes((prev) => (prev === null ? prev : Math.max(0, prev - 1)));
      recargar();
    });
    const dejarSensores = suscribirJornada('sensorRegistrado', (dato) => {
      const sensor = aSensorRegistrado(dato);
      if (!sensor) return;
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

  const valor = useMemo<JornadaValor>(
    () => ({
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
