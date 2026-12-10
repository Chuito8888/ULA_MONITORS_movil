import React from 'react';
import { Text, View } from 'react-native';
import { colores } from '../utils/colores';
import { infoEstado } from '../utils/sensores';

// Insignia con el estado de un sensor (mismos colores del Dashboard web)
interface ChipEstadoProps {
  estado: string;
  sinLecturas?: boolean;
}

export function ChipEstado({ estado, sinLecturas = false }: ChipEstadoProps) {
  // Sensor recién registrado: todavía no manda datos, pero no es una falla
  if (sinLecturas) {
    return (
      <View className="flex-row items-center self-start rounded-full border border-green-200 bg-white px-2.5 py-1">
        <View className="mr-1.5 h-2 w-2 rounded-full bg-green-300" />
        <Text className="text-xs font-bold text-[#052e16]">Esperando primera lectura</Text>
      </View>
    );
  }

  const info = infoEstado(estado);
  return (
    <View
      className="flex-row items-center self-start rounded-full px-2.5 py-1"
      style={{ backgroundColor: info.fondo }}>
      <View className="mr-1.5 h-2 w-2 rounded-full" style={{ backgroundColor: info.color }} />
      <Text className="text-xs font-bold" style={{ color: info.texto ?? colores.verdeOscuro }}>
        {info.label}
      </Text>
    </View>
  );
}
