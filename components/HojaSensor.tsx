import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Text, View } from 'react-native';
import type { IntervencionAbierta } from '../hooks/useCentros';
import { HISTORIAL_HORAS, useHistorialSensor } from '../hooks/useHistorialSensor';
import { colores } from '../utils/colores';
import {
  desdeFechaApi,
  formatearFechaHora,
  formatearNumero,
  formatearProfundidad,
  haceCuanto,
} from '../utils/formato';
import { infoEstado, POSICIONES, type Sensor, sinLecturas } from '../utils/sensores';
import { BarraRango } from './BarraRango';
import { ChipEstado } from './ChipEstado';
import { GraficoOxigeno } from './GraficoOxigeno';

// Detalle de un sensor, dentro de un bottom sheet (se abre al tocar un sensor en el detalle del centro)

function Dato({
  titulo,
  valor,
  detalle = null,
}: {
  titulo: string;
  valor: string;
  detalle?: string | null;
}) {
  return (
    <View className="flex-1 rounded-xl bg-[#eef6f0] p-3">
      <Text className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
        {titulo}
      </Text>
      <Text className="mt-0.5 text-lg font-bold text-[#052e16]">{valor}</Text>
      {detalle ? <Text className="text-xs text-gray-500">{detalle}</Text> : null}
    </View>
  );
}

interface HojaSensorProps {
  sensor: Sensor;
  // Intervenciones abiertas que apuntan a este sensor
  pendientes: IntervencionAbierta[];
  ahora: number;
}

export function HojaSensor({ sensor, pendientes, ahora }: HojaSensorProps) {
  const esperando = sinLecturas(sensor);
  const color = esperando ? '#86efac' : infoEstado(sensor.status).color;
  const lectura = sensor.last_reading;
  const historial = useHistorialSensor(sensor.id);

  return (
    <View className="px-2 pb-2">
      <ChipEstado estado={sensor.status} sinLecturas={esperando} />

      <View className="mt-3 flex-row gap-2">
        <Dato
          titulo="Última lectura"
          valor={lectura ? `${formatearNumero(lectura.value)} mg/L` : '—'}
          detalle={
            lectura
              ? `${haceCuanto(desdeFechaApi(lectura.at), ahora)} · ${formatearFechaHora(lectura.at)}`
              : 'Todavía no transmite'
          }
        />
        <Dato
          titulo="Rango aceptable"
          valor={`${formatearNumero(sensor.oxygen_min)}–${formatearNumero(sensor.oxygen_max)}`}
          detalle="mg/L"
        />
      </View>
      <View className="mt-2 flex-row gap-2">
        <Dato titulo="Profundidad" valor={`${formatearProfundidad(sensor.depth)} m`} />
        <Dato titulo="Posición" valor={POSICIONES[sensor.position] ?? sensor.position} />
      </View>
      <View className="mt-2 flex-row gap-2">
        <Dato
          titulo="Transmitiendo"
          valor={sensor.transmitting === undefined ? '—' : sensor.transmitting ? 'Sí' : 'No'}
        />
        <Dato titulo="Instalado" valor={formatearFechaHora(sensor.installed_at)} />
      </View>

      <View className="mt-2 rounded-xl bg-[#eef6f0] px-3 pb-3 pt-2">
        <BarraRango
          min={sensor.oxygen_min}
          max={sensor.oxygen_max}
          valor={lectura?.value}
          color={color}
        />
      </View>

      {/* Historial de las últimas 24 horas (GET /measurements) */}
      <View className="mt-4 rounded-xl border border-green-100 bg-white p-3">
        <Text className="mb-2 text-sm font-bold text-[#052e16]">
          Oxígeno en las últimas {HISTORIAL_HORAS} horas
        </Text>
        <GraficoOxigeno
          mediciones={historial.mediciones}
          min={sensor.oxygen_min}
          max={sensor.oxygen_max}
          ahora={ahora}
          cargando={historial.cargando}
          error={historial.error}
        />
      </View>

      {pendientes.length > 0 ? (
        <View className="mt-4">
          <Text className="mb-2 text-sm font-bold text-[#052e16]">
            Intervenciones abiertas de este sensor
          </Text>
          {pendientes.map((i) => (
            <View
              key={String(i.id)}
              className="mb-2 flex-row items-start rounded-xl border border-green-100 bg-white p-3">
              <Ionicons name="clipboard-outline" size={16} color={colores.verde} />
              <View className="ml-2 flex-1">
                <Text className="text-xs font-extrabold uppercase text-green-700">
                  #{i.id}
                  {i.created_at ? (
                    <Text className="font-normal normal-case text-gray-500">
                      {' '}
                      · {haceCuanto(desdeFechaApi(i.created_at), ahora)}
                    </Text>
                  ) : null}
                </Text>
                <Text className="text-sm text-gray-800" numberOfLines={2}>
                  {i.reason?.trim() || 'Sin motivo indicado'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text className="mt-4 text-sm text-gray-500">
          No hay intervenciones abiertas para este sensor.
        </Text>
      )}
    </View>
  );
}
