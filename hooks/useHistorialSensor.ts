import { useEffect, useState } from 'react';
import { resolveApiBaseUrl } from '../config/api';
import { useJornada } from '../context/JornadaContext';
import { ErrorApi, type ListaApi, pedir } from '../utils/apiCliente';
import { aFechaApi } from '../utils/formato';

// Lecturas de oxígeno de un sensor en las últimas 24 horas: GET /measurements?sensor_id=…&from=…
// El sensor manda una lectura cada 5 minutos (~288 al día); la API acepta hasta 1000 por página.

// Cuántas horas hacia atrás se piden; el gráfico muestra una barra por cada hora
export const HISTORIAL_HORAS = 24;
// Con 1000 por página, las 288 lecturas de un día entran en una sola petición
const POR_PAGINA = 1000;

// Solo se usan estos dos campos de cada medición que devuelve la API
export interface Medicion {
  timestamp: string;
  oxygen: number | null;
}

// Resultado guardado junto con el sensor que lo pidió
interface Estado {
  // Sensor al que corresponden los datos: si no coincide con el pedido, todavía se está cargando
  sensorId: number | string | null;
  mediciones: Medicion[];
  error: string | null;
}

// Devuelve las mediciones de oxígeno de las últimas 24 horas del sensor indicado.
// Vuelve a consultar cada vez que cambia el sensor o el token.
export function useHistorialSensor(sensorId: number | string) {
  const { token, expirarSesion } = useJornada();
  const baseUrl = resolveApiBaseUrl();
  const [estado, setEstado] = useState<Estado>({ sensorId: null, mediciones: [], error: null });

  useEffect(() => {
    if (!token || !baseUrl) return;
    // Si el sensor cambia antes de que llegue la respuesta, la respuesta vieja se ignora
    let activo = true;
    // Hora local del teléfono en el formato que usa la API (sin zona horaria)
    const desde = aFechaApi(new Date(Date.now() - HISTORIAL_HORAS * 60 * 60 * 1000));
    const ruta =
      `${baseUrl}/measurements?sensor_id=${encodeURIComponent(String(sensorId))}` +
      `&medition=oxygen&from=${encodeURIComponent(desde)}&page=1&page_size=${POR_PAGINA}`;

    pedir<ListaApi<Medicion>>(ruta, token)
      .then((r) => {
        if (activo) setEstado({ sensorId, mediciones: r?.data ?? [], error: null });
      })
      .catch((err: unknown) => {
        if (!activo) return;
        // Sesión vencida (401): el contexto manda al usuario de vuelta al login
        if (err instanceof ErrorApi && err.status === 401) {
          expirarSesion();
          return;
        }
        setEstado({
          sensorId,
          mediciones: [],
          error: err instanceof Error ? err.message : 'No se pudo cargar el historial.',
        });
      });

    // Al cambiar de sensor o desmontar, la petición en curso deja de contar
    return () => {
      activo = false;
    };
  }, [baseUrl, token, sensorId, expirarSesion]);

  // Mientras la respuesta guardada sea de otro sensor, se muestra "cargando"
  // para no mostrar datos de un sensor distinto
  const listo = estado.sensorId !== null && String(estado.sensorId) === String(sensorId);
  return {
    mediciones: listo ? estado.mediciones : [],
    cargando: !listo,
    error: listo ? estado.error : null,
  };
}
