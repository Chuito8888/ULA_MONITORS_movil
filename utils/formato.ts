import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

// Helpers para mostrar los datos de la API de forma legible
// La API entrega las fechas en hora de Chile y sin zona horaria ("2026-11-19T09:40:00"),
// así que se leen como hora local del teléfono, sin conversiones

export type NombreIcono = ComponentProps<typeof Ionicons>['name'];

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

// Texto de la API -> Date de JS (se arma a mano para no depender de cómo cada teléfono interpreta el texto)
export function desdeFechaApi(texto: string): Date {
  const [dia, hora = '00:00:00'] = texto.split('T');
  const [anio, mes, d] = dia.split('-').map(Number);
  const [hh, mm, ss] = hora.split(':').map((parte) => Math.floor(Number(parte)));
  return new Date(anio, mes - 1, d, hh, mm, ss || 0);
}

// Date de JS -> texto como lo usa la API ("2026-11-19T09:40:00"), en hora local
export function aFechaApi(fecha: Date): string {
  return (
    `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}` +
    `T${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}:${dosDigitos(fecha.getSeconds())}`
  );
}

// Date de JS -> "09:40"
export function formatearHora(fecha: Date | null): string {
  if (!fecha) return '';
  return `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
}

// Texto de la API -> "19-11 09:40"
export function formatearFechaHora(texto: string | null | undefined): string {
  if (!texto) return '—';
  const fecha = desdeFechaApi(texto);
  return `${dosDigitos(fecha.getDate())}-${dosDigitos(fecha.getMonth() + 1)} ${formatearHora(fecha)}`;
}

// "recién", "hace 5 min", "hace 2 h". Recibe "ahora" para que la pantalla controle cada cuánto se redibuja
export function haceCuanto(fecha: Date, ahora: number): string {
  const minutos = Math.floor((ahora - fecha.getTime()) / 60000);
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 48) return `hace ${horas} h`;
  return `hace ${Math.floor(horas / 24)} días`;
}

// Números con coma decimal, como se escriben en Chile: 4.1 -> "4,1"
export function formatearNumero(valor: number | null | undefined, decimales = 1): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return valor.toFixed(decimales).replace('.', ',');
}

// 1 -> "1 sensor", 3 -> "3 sensores"
export function plural(n: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

// Para buscar sin importar mayúsculas ni tildes: "Chiloé" -> "chiloe"
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Profundidad sin decimales de sobra: 10 -> "10", 7.5 -> "7,5"
export function formatearProfundidad(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',');
}

// Resultados posibles al cerrar una intervención (campo "outcome" de la API)
const RESULTADOS: Record<string, { titulo: string; icono: NombreIcono }> = {
  back_online: { titulo: 'Volvió a transmitir', icono: 'wifi-outline' },
  replaced: { titulo: 'Sensor reemplazado', icono: 'swap-horizontal-outline' },
  reconfigured: { titulo: 'Reconfigurado', icono: 'options-outline' },
  no_fault_found: { titulo: 'Sin falla encontrada', icono: 'checkmark-done-outline' },
};

// Valores de "outcome" en el orden en que se muestran
export const VALORES_RESULTADO = Object.keys(RESULTADOS);

export function nombreResultado(valor: string | null | undefined): string {
  if (!valor) return 'Sin resultado';
  return RESULTADOS[valor]?.titulo ?? valor;
}

export function iconoResultado(valor: string | null | undefined): NombreIcono {
  return (valor && RESULTADOS[valor]?.icono) || 'checkmark-outline';
}

// "las_mamadas_tec" -> "LM" (para el círculo del avatar)
export function iniciales(nombre: string | null | undefined): string {
  const partes = (nombre ?? '').split(/[\s._-]+/).filter(Boolean);
  if (partes.length === 0) return '?';
  return partes
    .slice(0, 2)
    .map((parte) => parte[0])
    .join('')
    .toUpperCase();
}
