// Imports solo de tipos ("import type"): no agregan código a la app, solo ayudan a TypeScript
import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

// Helpers para mostrar los datos de la API de forma legible
// La API entrega las fechas en hora de Chile y sin zona horaria ("2026-11-19T09:40:00"),
// así que se leen como hora local del teléfono, sin conversiones

// Nombre válido de un ícono de Ionicons ("wifi-outline", "checkmark-done-outline"...)
// Si se escribe mal un nombre, TypeScript lo marca como error
export type NombreIcono = ComponentProps<typeof Ionicons>['name'];

// Completa con un cero a la izquierda: 7 -> "07", 12 -> "12"
function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

// Texto de la API -> Date de JS (se arma a mano para no depender de cómo cada teléfono interpreta el texto)
export function desdeFechaApi(texto: string): Date {
  // "2026-11-19T09:40:00" -> fecha "2026-11-19" y hora "09:40:00" (si no trae hora, medianoche)
  const [dia, hora = '00:00:00'] = texto.split('T');
  const [anio, mes, d] = dia.split('-').map(Number);
  // Math.floor descarta los microsegundos que a veces trae la API ("00.123456" -> 0)
  const [hh, mm, ss] = hora.split(':').map((parte) => Math.floor(Number(parte)));
  // En JS los meses van de 0 a 11, por eso "mes - 1"
  return new Date(anio, mes - 1, d, hh, mm, ss || 0);
}

// Date de JS -> texto como lo usa la API ("2026-11-19T09:40:00"), en hora local
export function aFechaApi(fecha: Date): string {
  // getMonth() va de 0 a 11, por eso se le suma 1
  return (
    `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}` +
    `T${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}:${dosDigitos(fecha.getSeconds())}`
  );
}

// Date de JS -> "09:40"
export function formatearHora(fecha: Date | null): string {
  // Sin fecha, texto vacío (así no aparece "NaN:NaN" en pantalla)
  if (!fecha) return '';
  return `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
}

// Texto de la API -> "19-11 09:40"
export function formatearFechaHora(texto: string | null | undefined): string {
  // Si la API no trae la fecha, se muestra un guion
  if (!texto) return '—';
  const fecha = desdeFechaApi(texto);
  return `${dosDigitos(fecha.getDate())}-${dosDigitos(fecha.getMonth() + 1)} ${formatearHora(fecha)}`;
}

// "recién", "hace 5 min", "hace 2 h". Recibe "ahora" para que la pantalla controle cada cuánto se redibuja
export function haceCuanto(fecha: Date, ahora: number): string {
  // Diferencia en minutos (60000 ms = 1 minuto)
  const minutos = Math.floor((ahora - fecha.getTime()) / 60000);
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  // Hasta 2 días se cuenta en horas; después, en días
  if (horas < 48) return `hace ${horas} h`;
  return `hace ${Math.floor(horas / 24)} días`;
}

// Números con coma decimal, como se escriben en Chile: 4.1 -> "4,1"
// "decimales" es opcional: si no se pasa, se usa 1
export function formatearNumero(valor: number | null | undefined, decimales = 1): string {
  // Sin valor (o un valor que no es número) se muestra un guion
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return valor.toFixed(decimales).replace('.', ',');
}

// 1 -> "1 sensor", 3 -> "3 sensores"
// Por defecto agrega una "s"; para palabras irregulares se pasa el plural: plural(n, 'pontón', 'pontones')
export function plural(n: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

// Para buscar sin importar mayúsculas ni tildes: "Chiloé" -> "chiloe"
// normalize('NFD') separa cada letra de su tilde ("é" -> "e" + tilde) y la expresión regular
// borra las tildes sueltas (el rango Unicode de las marcas diacríticas)
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Profundidad sin decimales de sobra: 10 -> "10", 7.5 -> "7,5"
export function formatearProfundidad(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  // Enteros sin decimales; el resto con un decimal y coma
  return Number.isInteger(valor) ? String(valor) : valor.toFixed(1).replace('.', ',');
}

// Resultados posibles al cerrar una intervención (campo "outcome" de la API)
// Clave = valor que envía/recibe la API, titulo = texto en pantalla, icono = ícono de Ionicons
const RESULTADOS: Record<string, { titulo: string; icono: NombreIcono }> = {
  back_online: { titulo: 'Volvió a transmitir', icono: 'wifi-outline' },
  replaced: { titulo: 'Sensor reemplazado', icono: 'swap-horizontal-outline' },
  reconfigured: { titulo: 'Reconfigurado', icono: 'options-outline' },
  no_fault_found: { titulo: 'Sin falla encontrada', icono: 'checkmark-done-outline' },
};

// Valores de "outcome" en el orden en que se muestran
// ['back_online', 'replaced', 'reconfigured', 'no_fault_found']
export const VALORES_RESULTADO = Object.keys(RESULTADOS);

// "back_online" -> "Volvió a transmitir"
// Si la API manda un resultado que no está en la lista, se muestra tal cual
export function nombreResultado(valor: string | null | undefined): string {
  if (!valor) return 'Sin resultado';
  return RESULTADOS[valor]?.titulo ?? valor;
}

// "back_online" -> "wifi-outline"; para un resultado vacío o desconocido, un visto genérico
export function iconoResultado(valor: string | null | undefined): NombreIcono {
  return (valor && RESULTADOS[valor]?.icono) || 'checkmark-outline';
}

// "las_mamadas_tec" -> "LM" (para el círculo del avatar)
export function iniciales(nombre: string | null | undefined): string {
  // Se separa por espacios, puntos, guiones bajos o guiones, y se descartan los trozos vacíos
  const partes = (nombre ?? '').split(/[\s._-]+/).filter(Boolean);
  // Sin nombre se muestra "?"
  if (partes.length === 0) return '?';
  // Primera letra de las dos primeras palabras, en mayúscula
  return partes
    .slice(0, 2)
    .map((parte) => parte[0])
    .join('')
    .toUpperCase();
}
