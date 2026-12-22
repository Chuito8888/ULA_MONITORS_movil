import { colores } from './colores';
import { desdeFechaApi, type NombreIcono } from './formato';

// Tipos y helpers de sensores, tal como los entrega GET /sensors

// Estados posibles de un sensor según la API
// ok = funcionando, out_of_range = oxígeno fuera del rango, no_data = no está transmitiendo
export type EstadoSensor = 'ok' | 'out_of_range' | 'no_data';

// Un sensor con los campos que devuelve GET /sensors
export interface Sensor {
  id: number | string;
  site_id: number | string;
  sensor_name: string;
  // "jaula" o "ponton"
  position: string;
  // Profundidad en metros
  depth: number;
  // Rango aceptable de oxígeno disuelto (mg/L)
  oxygen_min: number;
  oxygen_max: number;
  transmitting?: boolean;
  installed_at?: string | null;
  // Última medición: valor de oxígeno y fecha (null si nunca ha medido)
  last_reading?: { value: number; at: string } | null;
  // Se acepta cualquier texto por si la API agrega estados nuevos
  status: EstadoSensor | string;
}

// Textos, íconos y colores de cada estado (los colores van por style: utils/ no lo lee Tailwind)
// color = color fuerte (barras e íconos), fondo = fondo de la etiqueta, texto = color del texto de la etiqueta
export const ESTADOS_SENSOR: Record<
  EstadoSensor,
  { label: string; color: string; fondo: string; texto: string; icono: NombreIcono }
> = {
  out_of_range: {
    label: 'Fuera de rango',
    color: colores.ambar,
    fondo: '#fdf1cf',
    texto: '#5a4100',
    icono: 'trending-down-outline',
  },
  no_data: {
    label: 'Sin transmitir',
    color: colores.coral,
    fondo: '#fde2e2',
    texto: '#6e1c1c',
    icono: 'cloud-offline-outline',
  },
  ok: {
    label: 'Funcionando',
    color: colores.verde,
    fondo: colores.verdeSuave,
    texto: colores.verdeOscuro,
    icono: 'checkmark-circle-outline',
  },
};

// Información visual de un estado; si la API manda un estado desconocido, se muestra como "Funcionando"
export function infoEstado(estado: string) {
  return ESTADOS_SENSOR[estado as EstadoSensor] ?? ESTADOS_SENSOR.ok;
}

// Valor de "position" en la API -> texto para mostrar
export const POSICIONES: Record<string, string> = {
  jaula: 'Jaula',
  ponton: 'Pontón',
};

// Un sensor recién registrado todavía no tiene lecturas
export function sinLecturas(sensor: Sensor): boolean {
  return !sensor.last_reading;
}

// Cuántos sensores hay en cada estado. Los que aún no tienen lecturas se cuentan aparte:
// no transmitir todavía no es una falla
export function contarEstados(sensores: Sensor[]) {
  return {
    ok: sensores.filter((s) => s.status === 'ok' && !sinLecturas(s)).length,
    fuera: sensores.filter((s) => s.status === 'out_of_range').length,
    sinDatos: sensores.filter((s) => s.status === 'no_data' && !sinLecturas(s)).length,
    nuevos: sensores.filter((s) => sinLecturas(s)).length,
  };
}

// Orden de "qué revisar al llegar": fuera de rango (oxígeno más bajo primero), luego sin transmitir
// (el que lleva más tiempo callado primero), después los que esperan su primera lectura y al final los que funcionan
// Número más bajo = más urgente. El 2 queda para los sensores nuevos (ver prioridad())
const PRIORIDAD: Record<string, number> = { out_of_range: 0, no_data: 1, ok: 3 };

// Prioridad de un sensor: los nuevos (sin lecturas) son 2; los estados desconocidos van al final (3)
function prioridad(sensor: Sensor): number {
  return sinLecturas(sensor) ? 2 : (PRIORIDAD[sensor.status] ?? 3);
}

// Función de orden para .sort(): un número negativo deja "a" antes que "b"
export function porCriticidad(a: Sensor, b: Sensor): number {
  const pa = prioridad(a);
  const pb = prioridad(b);
  // Primero se ordena por prioridad
  if (pa !== pb) return pa - pb;
  // Con la misma prioridad y ambos con lecturas:
  if (a.last_reading && b.last_reading) {
    // Sin transmitir: primero el que dejó de transmitir hace más tiempo (lectura más antigua)
    if (pa === 1) {
      return (
        desdeFechaApi(a.last_reading.at).getTime() - desdeFechaApi(b.last_reading.at).getTime()
      );
    }
    // El resto: primero el que tiene menos oxígeno
    return a.last_reading.value - b.last_reading.value;
  }
  // Si no hay lecturas para comparar, por nombre en orden alfabético
  return a.sensor_name.localeCompare(b.sensor_name);
}
