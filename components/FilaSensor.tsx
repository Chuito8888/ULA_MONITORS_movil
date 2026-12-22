import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { colores } from '../utils/colores';
import { desdeFechaApi, formatearNumero, formatearProfundidad, haceCuanto } from '../utils/formato';
import { infoEstado, POSICIONES, type Sensor, sinLecturas } from '../utils/sensores';
import { BarraRango } from './BarraRango';

// Fila de un sensor dentro de un centro: estado, última lectura y dónde cae respecto de su rango
interface FilaSensorProps {
  sensor: Sensor;
  ultima: boolean;
  // Momento actual (ms), para el "hace X min"
  ahora: number;
  onPress: () => void;
}

export function FilaSensor({ sensor, ultima, ahora, onPress }: FilaSensorProps) {
  const info = infoEstado(sensor.status);
  const esperando = sinLecturas(sensor);
  const color = esperando ? '#86efac' : info.color;
  const lectura = sensor.last_reading;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${sensor.sensor_name}, ${esperando ? 'sin lecturas aún' : info.label}`}
      className={`flex-row items-center px-4 py-3 active:bg-green-50 ${ultima ? '' : 'border-b border-green-50'}`}>
      <View
        className="mr-3 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: `${color}33` }}>
        <Ionicons
          name={esperando ? 'hourglass-outline' : info.icono}
          size={20}
          color={esperando ? colores.verde : color}
        />
      </View>

      <View className="flex-1 pr-3">
        <Text className="text-base font-bold text-[#052e16]" numberOfLines={1}>
          {sensor.sensor_name}
        </Text>
        <Text className="text-xs text-gray-500">
          {POSICIONES[sensor.position] ?? sensor.position} · {formatearProfundidad(sensor.depth)} m
          · {lectura ? haceCuanto(desdeFechaApi(lectura.at), ahora) : 'sin lecturas aún'}
        </Text>
        <BarraRango
          min={sensor.oxygen_min}
          max={sensor.oxygen_max}
          valor={lectura?.value}
          color={color}
          conTexto={false}
        />
      </View>

      <View className="items-end">
        <Text
          className="text-xl font-extrabold"
          style={{ color: esperando || sensor.status === 'no_data' ? '#9ca3af' : info.texto }}>
          {lectura ? formatearNumero(lectura.value) : '—'}
        </Text>
        <Text className="text-[11px] text-gray-500">mg/L</Text>
      </View>
    </Pressable>
  );
}
