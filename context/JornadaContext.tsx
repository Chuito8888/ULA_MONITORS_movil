// Hooks de React que usa este archivo:
// - createContext / useContext: crean y leen el "contexto", un valor compartido por todas las pantallas
//   que están dentro del JornadaProvider (sin tener que pasarlo por props de pantalla en pantalla)
// - useState: guarda datos que, al cambiar, vuelven a dibujar la pantalla
// - useEffect: ejecuta código después de dibujar (aquí, suscribirse a los eventos de la jornada)
// - useMemo: recuerda un valor calculado y solo lo recalcula si cambian sus dependencias
// - useCallback: igual que useMemo, pero para funciones (así no se crea una función nueva en cada render)
// - useRef: guarda un valor que sobrevive entre renders pero que, al cambiar, NO vuelve a dibujar
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
// URL base de la API, leída desde el archivo .env
import { resolveApiBaseUrl } from '../config/api';
// Cliente HTTP mínimo: pedir() hace una petición y pedirTodas() recorre todas las páginas de un listado
import { ErrorApi, type ListaApi, pedir, pedirTodas } from '../utils/apiCliente';
// Avisos que emiten otras pantallas (cerrar intervención, registrar sensor)
import { suscribirJornada } from '../utils/eventosJornada';
// Convierte el texto de fecha de la API en un Date de JavaScript
import { desdeFechaApi } from '../utils/formato';
// Lee el contenido del token JWT (usuario y vencimiento)
import { leerToken } from '../utils/jwt';

// Datos de "Mi jornada" del técnico, sacados de la API real:
// - intervenciones que cerró en la jornada (GET /interventions?status=closed, filtradas por closed_by)
// - intervenciones pendientes (GET /interventions?status=open, total de meta.totalCount)
// - centros y sensores (GET /sites, GET /sensors) para mostrar nombres en vez de ids
// - sensores que registró desde la app (eventos de POST /sensors: la API no guarda quién creó cada sensor)
// Vive sobre las pestañas, así escucha lo que se hace en cualquier pantalla aunque el perfil no esté abierto.

// Lo ocurrido en las últimas 12 horas cuenta como "la jornada" del técnico
// (12 h × 60 min × 60 s × 1000 ms = 12 horas expresadas en milisegundos)
export const JORNADA_MS = 12 * 60 * 60 * 1000;

// La API a veces entrega los ids como número y otras como texto, así que se aceptan ambos
type Id = string | number;

// Una intervención cerrada, con los campos que devuelve GET /interventions?status=closed
// Los campos con "?" pueden no venir en la respuesta
export interface IntervencionCerrada {
  id: Id;
  // Centro de cultivo donde ocurrió
  site_id: Id;
  // Sensor que la originó (puede no tener sensor asociado)
  sensor_id?: Id | null;
  // Motivo por el que se abrió
  reason?: string | null;
  // Usuario que la abrió
  opened_by?: string | null;
  // Fecha de apertura, en hora de Chile
  created_at?: string | null;
  // Resultado del cierre: back_online, replaced, reconfigured o no_fault_found
  outcome: string | null;
  // Notas que escribió el técnico al cerrarla
  outcome_notes?: string | null;
  // Usuario que la cerró (se compara con el usuario de la sesión)
  closed_by: string | null;
  // Fecha de cierre, en hora de Chile
  closed_at: string | null;
}

// Un sensor que el técnico registró desde la app durante la jornada
export interface SensorRegistrado {
  id: Id;
  site_id: Id;
  sensor_name: string;
  // Profundidad en metros (null si la API no la devolvió)
  depth: number | null;
  // Momento (ms) en que se registró desde la app
  registradoEn: number;
}

// Solo lo necesario de un centro para mostrar su nombre
interface Centro {
  id: Id;
  name: string;
}

// Solo lo necesario de un sensor para mostrar su nombre
interface Sensor {
  id: Id;
  sensor_name: string;
}

// Función de orden para .sort(): deja primero la intervención cerrada más recientemente
// (devuelve un número positivo si "b" es más nueva que "a")
function masRecienteCerrada(a: IntervencionCerrada, b: IntervencionCerrada): number {
  return desdeFechaApi(b.closed_at ?? '').getTime() - desdeFechaApi(a.closed_at ?? '').getTime();
}

// Convierte la respuesta de POST /sensors en un sensor registrado (si no trae lo mínimo, se ignora)
function aSensorRegistrado(dato: unknown): SensorRegistrado | null {
  // Si no es un objeto, no se puede leer nada de él
  if (!dato || typeof dato !== 'object') return null;
  // Se trata como un objeto con claves de texto para poder leer sus campos
  const s = dato as Record<string, unknown>;
  // Sin id o sin centro no se puede mostrar en la lista
  if (s.id === undefined || s.site_id === undefined) return null;
  // El nombre puede venir como "sensor_name" o como "name"; si no viene ninguno se usa "Sensor"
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
    // Se guarda la hora actual para saber después si sigue dentro de la jornada
    registradoEn: Date.now(),
  };
}

// Todo lo que el contexto entrega a las pantallas que llaman a useJornada()
interface JornadaValor {
  // Token de la sesión, para que otras pestañas (ej. Centros) consulten la API
  token: string | null;
  // Llamar cuando la API responde 401: vuelve al login
  expirarSesion: () => void;
  // Nombre de usuario con el que se inició sesión (campo "sub" del token)
  usuario: string | null;
  // Cuándo vence la sesión (campo "exp" del token)
  venceSesion: Date | null;
  // Intervenciones que cerró este técnico en las últimas 12 horas, la más reciente primero
  cerradas: IntervencionCerrada[];
  // Sensores que registró desde la app en las últimas 12 horas
  sensoresRegistrados: SensorRegistrado[];
  // Cantidad de intervenciones abiertas; null mientras no se ha podido consultar
  pendientes: number | null;
  // Devuelve el nombre de un centro a partir de su id (o "Centro 3" si no se encuentra)
  nombreCentro: (siteId: Id) => string;
  // Devuelve el nombre de un sensor a partir de su id (null si la intervención no tiene sensor)
  nombreSensor: (sensorId: Id | null | undefined) => string | null;
  // true solo durante la primera carga
  cargando: boolean;
  // Mensaje de error para mostrar en pantalla (null si todo salió bien)
  error: string | null;
  // Hora de la última consulta exitosa a la API
  actualizado: Date | null;
  // Vuelve a consultar la API (lo usan el pull to refresh y el refresco automático)
  recargar: () => Promise<void>;
}

// El contexto parte en null: así useJornada() puede detectar si se usó fuera del JornadaProvider
const JornadaContext = createContext<JornadaValor | null>(null);

interface JornadaProviderProps {
  // Token de la sesión; null si nadie ha iniciado sesión
  token: string | null;
  // Se llama si la API responde 401 (token vencido o inválido)
  onNoAutorizado?: () => void;
  // Las pantallas que podrán usar useJornada()
  children: React.ReactNode;
}

// Componente que guarda los datos de la jornada y los comparte con todas las pestañas
// Se usa en navigation/TabsNavigator.tsx envolviendo el Tab.Navigator
export function JornadaProvider({ token, onNoAutorizado, children }: JornadaProviderProps) {
  const baseUrl = resolveApiBaseUrl();
  // useMemo: el token solo se decodifica de nuevo cuando cambia (no en cada render)
  const contenidoToken = useMemo(() => leerToken(token), [token]);
  // "sub" es el nombre de usuario dentro del token
  const usuario = contenidoToken?.sub ?? null;
  // "exp" viene en segundos; Date espera milisegundos, por eso se multiplica por 1000
  const venceSesion = useMemo(
    () => (contenidoToken?.exp ? new Date(contenidoToken.exp * 1000) : null),
    [contenidoToken]
  );

  // useState: cada dato de la jornada se guarda en su propio estado.
  // Al llamar a su "set...", React vuelve a dibujar las pantallas que lo usan
  const [cerradas, setCerradas] = useState<IntervencionCerrada[]>([]);
  const [sensoresRegistrados, setSensoresRegistrados] = useState<SensorRegistrado[]>([]);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [centros, setCentros] = useState<Centro[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  // Solo se puede consultar la API si hay sesión y URL configurada
  const puedeConsultar = Boolean(token && baseUrl);
  // Si se puede consultar, se parte "cargando" para mostrar los indicadores desde el primer render
  const [cargando, setCargando] = useState<boolean>(puedeConsultar);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  // Si falta la URL en el .env, ese es el error que se muestra; si no, el de la última carga
  const error = baseUrl
    ? errorCarga
    : 'No está configurada la URL base de la API. Revisa tu archivo .env.';

  // Si se piden varias recargas seguidas, solo se aplica la respuesta de la última
  // useRef: el número cambia sin redibujar la pantalla y conserva su valor entre renders
  const ultimaPeticion = useRef(0);

  // Consulta la API y actualiza todos los datos de la jornada
  // useCallback: la función se mantiene igual entre renders mientras no cambien sus dependencias,
  // así los efectos que dependen de ella (perfil y suscripciones) no se reinician sin motivo
  const recargar = useCallback(async () => {
    // Sin sesión o sin URL no hay nada que consultar
    if (!token || !baseUrl) return;
    // Se numera esta petición para saber después si sigue siendo la más reciente
    const numero = ++ultimaPeticion.current;
    try {
      // Las cuatro consultas se hacen a la vez (Promise.all) para que la carga sea más rápida
      const [abiertas, todasCerradas, sitios, todosSensores] = await Promise.all([
        // Pendientes: se pide una página de 1 elemento, porque solo interesa el total (meta.totalCount)
        pedir<ListaApi<unknown>>(`${baseUrl}/interventions?status=open&page=1&page_size=1`, token),
        // Todas las cerradas (de todos los técnicos); abajo se filtran las de este usuario
        pedirTodas<IntervencionCerrada>(baseUrl, '/interventions?status=closed', token),
        // Centros y sensores, solo para traducir ids a nombres
        pedirTodas<Centro>(baseUrl, '/sites', token),
        pedirTodas<Sensor>(baseUrl, '/sensors', token),
      ]);
      // Si mientras tanto se pidió otra recarga, esta respuesta ya está vieja y se descarta
      if (numero !== ultimaPeticion.current) return;

      // Inicio de la jornada: ahora menos 12 horas
      const desde = Date.now() - JORNADA_MS;
      setCerradas(
        todasCerradas
          // Solo las que cerró este usuario, que tengan fecha de cierre y que estén dentro de la jornada
          .filter(
            (i) =>
              i.closed_by === usuario &&
              i.closed_at &&
              desdeFechaApi(i.closed_at).getTime() >= desde
          )
          .sort(masRecienteCerrada)
      );
      // Si la API no trae el total, se usa el largo de la lista; si no trae nada, 0
      setPendientes(abiertas?.meta?.totalCount ?? abiertas?.data?.length ?? 0);
      setCentros(sitios);
      setSensores(todosSensores);
      setActualizado(new Date());
      // La carga salió bien: se borra cualquier error anterior
      setErrorCarga(null);
    } catch (err: unknown) {
      // Un error de una petición vieja tampoco se muestra
      if (numero !== ultimaPeticion.current) return;
      // 401 = token vencido o inválido: se cierra la sesión y se vuelve al login
      if (err instanceof ErrorApi && err.status === 401) {
        onNoAutorizado?.();
        return;
      }
      // Cualquier otro error se muestra en el perfil
      setErrorCarga(err instanceof Error ? err.message : 'No se pudo cargar tu jornada.');
    } finally {
      // finally se ejecuta haya error o no: la primera carga termina aquí
      if (numero === ultimaPeticion.current) setCargando(false);
    }
  }, [baseUrl, token, usuario, onNoAutorizado]);

  // La carga la dispara el perfil al abrirse (useFocusEffect); aquí solo se escuchan los eventos

  // Escucha lo que el técnico hace en las otras pantallas
  // useEffect: se suscribe al montar el provider y, en la función que devuelve (limpieza),
  // se desuscribe al desmontarse, para no dejar oyentes "fantasma"
  useEffect(() => {
    // Cuando se cierra una intervención en la pestaña Intervenciones
    const dejarCierres = suscribirJornada('intervencionCerrada', () => {
      // Se descuenta al instante y luego se confirma con la API
      // (forma funcional de set: recibe el valor anterior; nunca baja de 0)
      setPendientes((prev) => (prev === null ? prev : Math.max(0, prev - 1)));
      recargar();
    });
    // Cuando se registra un sensor en la pestaña Centros
    const dejarSensores = suscribirJornada('sensorRegistrado', (dato) => {
      const sensor = aSensorRegistrado(dato);
      if (!sensor) return;
      // El nuevo va primero; si ya estaba en la lista (mismo id), se quita la copia vieja
      setSensoresRegistrados((prev) => [
        sensor,
        ...prev.filter((s) => String(s.id) !== String(sensor.id)),
      ]);
    });
    // Limpieza: deja de escuchar ambos eventos
    return () => {
      dejarCierres();
      dejarSensores();
    };
  }, [recargar]);

  // Buscador de nombres de centros. Se arma un Map (id -> nombre) una sola vez cada vez que
  // cambian los centros, y así cada búsqueda es instantánea en vez de recorrer toda la lista
  const nombreCentro = useMemo(() => {
    const mapa = new Map(centros.map((c) => [String(c.id), c.name]));
    return (siteId: Id) => mapa.get(String(siteId)) ?? `Centro ${siteId}`;
  }, [centros]);

  // Lo mismo para los sensores; si la intervención no tiene sensor, devuelve null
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
    // Antes de la primera consulta se muestran todos
    if (!actualizado) return sensoresRegistrados;
    const desde = actualizado.getTime() - JORNADA_MS;
    return sensoresRegistrados.filter((s) => s.registradoEn >= desde);
  }, [sensoresRegistrados, actualizado]);

  // Para que otras pestañas (ej. Centros) puedan cerrar la sesión si la API responde 401
  const expirarSesion = useCallback(() => {
    onNoAutorizado?.();
  }, [onNoAutorizado]);

  // Se agrupa todo en un solo objeto. useMemo evita crear un objeto nuevo en cada render:
  // si el objeto cambiara siempre, todas las pantallas que usan useJornada() se redibujarían sin necesidad
  const valor = useMemo<JornadaValor>(
    () => ({
      token,
      expirarSesion,
      usuario,
      venceSesion,
      cerradas,
      // Se entrega la lista ya filtrada por la jornada
      sensoresRegistrados: sensoresDeJornada,
      pendientes,
      nombreCentro,
      nombreSensor,
      cargando,
      error,
      actualizado,
      recargar,
    }),
    // Dependencias: si cambia cualquiera de estos valores, se arma un objeto nuevo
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

  // Todo lo que esté dentro (children) puede leer "valor" con useJornada()
  return <JornadaContext.Provider value={valor}>{children}</JornadaContext.Provider>;
}

// Hook propio para leer los datos de la jornada desde cualquier pantalla:
//   const { usuario, cerradas, recargar } = useJornada();
export function useJornada(): JornadaValor {
  const valor = useContext(JornadaContext);
  // Si es null, la pantalla quedó fuera del JornadaProvider: se avisa con un error claro
  if (!valor) {
    throw new Error('useJornada debe usarse dentro de un JornadaProvider');
  }
  return valor;
}
