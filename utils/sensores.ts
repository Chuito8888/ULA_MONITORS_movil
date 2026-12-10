import { colores } from './colores';
import { desdeFechaApi, type NombreIcono } from './formato';

// Tipos y helpers de sensores, tal como los entrega GET /sensors

export type EstadoSensor = 'ok' | 'out_of_range' | 'no_data';

export interface Sensor {
  id: number | string;
  site_id: number | string;
  sensor_name: string;
  position: string;
  depth: number;
  oxygen_min: number;
  oxygen_max: number;
  transmitting?: boolean;
  installed_at?: string | null;
  last_reading?: { value: number; at: string } | null;
  status: EstadoSensor | string;
}

// Textos, íconos y colores de cada estado (los colores van por style: utils/ no lo lee Tailwind)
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

export function infoEstado(estado: string) {
  return ESTADOS_SENSOR[estado as EstadoSensor] ?? ESTADOS_SENSOR.ok;
}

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
const PRIORIDAD: Record<string, number> = { out_of_range: 0, no_data: 1, ok: 3 };

function prioridad(sensor: Sensor): number {
  return sinLecturas(sensor) ? 2 : (PRIORIDAD[sensor.status] ?? 3);
}

export function porCriticidad(a: Sensor, b: Sensor): number {
  const pa = prioridad(a);
  const pb = prioridad(b);
  if (pa !== pb) return pa - pb;
  if (a.last_reading && b.last_reading) {
    if (pa === 1) {
      return (
        desdeFechaApi(a.last_reading.at).getTime() - desdeFechaApi(b.last_reading.at).getTime()
      );
    }
    return a.last_reading.value - b.last_reading.value;
  }
  return a.sensor_name.localeCompare(b.sensor_name);
}
