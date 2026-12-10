import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ResumenCentro } from '../hooks/useCentros';
import { colores, sombraSuave } from '../utils/colores';
import { plural } from '../utils/formato';
import { contarEstados } from '../utils/sensores';

// Tarjeta de un centro de cultivo: cuántos sensores tiene, en qué estado están y cuánto trabajo pendiente hay
// Mismo estilo que las tarjetas de Intervenciones (blanca, borde izquierdo verde y sombra suave)

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <View className="mr-4 mt-1 flex-row items-center">
      <View className="mr-1.5 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
      <Text className="text-xs font-medium text-gray-600">{texto}</Text>
    </View>
  );
}

interface TarjetaCentroProps {
  resumen: ResumenCentro;
  onPress: () => void;
}

export function TarjetaCentro({ resumen, onPress }: TarjetaCentroProps) {
  const { centro, sensores, pendientes } = resumen;
  const { ok, fuera, sinDatos, nuevos } = contarEstados(sensores);
  const total = sensores.length;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Centro ${centro.name}, ${plural(pendientes.length, 'intervención pendiente', 'intervenciones pendientes')}`}
      className={`mb-3 rounded-2xl border-l-4 bg-white p-4 active:opacity-90 ${centro.active ? '' : 'opacity-70'}`}
      style={[sombraSuave, { borderLeftColor: centro.active ? colores.acento : '#9ca3af' }]}>
      <View className="flex-row items-start">
        <View
          className="mr-3 h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: centro.active ? colores.encabezado : '#9ca3af' }}>
          <Ionicons name="location" size={20} color="#ffffff" />
        </View>
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center">
            <Text className="mr-2 text-lg font-bold text-[#052e16]">{centro.name}</Text>
            {!centro.active ? (
              <View className="rounded-full bg-gray-200 px-2 py-0.5">
                <Text className="text-[11px] font-bold text-gray-700">Inactivo</Text>
              </View>
            ) : null}
          </View>
          <Text className="text-sm text-gray-600">
            {centro.area ?? 'Sin zona'} · {plural(total, 'sensor', 'sensores')}
          </Text>
        </View>
        {pendientes.length > 0 ? (
          <View className="flex-row items-center rounded-full bg-[#f6fec3] px-2.5 py-1">
            <Ionicons name="clipboard-outline" size={12} color="#033d29" />
            <Text className="ml-1 text-xs font-bold text-[#033d29]">
              {plural(pendientes.length, 'pendiente')}
            </Text>
          </View>
        ) : (
          <View className="flex-row items-center rounded-full bg-green-50 px-2.5 py-1">
            <Ionicons name="checkmark-done" size={12} color={colores.verde} />
            <Text className="ml-1 text-xs font-bold text-green-700">Al día</Text>
          </View>
        )}
      </View>

      {total > 0 ? (
        <>
          {/* Proporción de sensores en cada estado */}
          <View className="mt-3 h-2.5 flex-row overflow-hidden rounded-full bg-[#e5efe9]">
            {fuera > 0 ? <View style={{ flex: fuera, backgroundColor: colores.ambar }} /> : null}
            {sinDatos > 0 ? (
              <View style={{ flex: sinDatos, backgroundColor: colores.coral }} />
            ) : null}
            {ok > 0 ? <View style={{ flex: ok, backgroundColor: colores.verde }} /> : null}
            {nuevos > 0 ? <View style={{ flex: nuevos, backgroundColor: '#86efac' }} /> : null}
          </View>
          <View className="mt-2 flex-row flex-wrap">
            <Leyenda color={colores.verde} texto={`${ok} OK`} />
            {fuera > 0 ? <Leyenda color={colores.ambar} texto={`${fuera} fuera de rango`} /> : null}
            {sinDatos > 0 ? (
              <Leyenda color={colores.coral} texto={`${sinDatos} sin transmitir`} />
            ) : null}
            {nuevos > 0 ? <Leyenda color="#86efac" texto={plural(nuevos, 'nuevo')} /> : null}
          </View>
        </>
      ) : (
        <Text className="mt-3 text-sm text-gray-500">Todavía no tiene sensores registrados.</Text>
      )}

      <View className="mt-3 flex-row items-center justify-between border-t border-green-50 pt-2.5">
        <Text className="text-xs text-gray-500">{centro.code ? `Código ${centro.code}` : ''}</Text>
        <View className="flex-row items-center">
          <Text className="mr-0.5 text-xs font-semibold text-green-700">Ver detalle</Text>
          <Ionicons name="chevron-forward" size={14} color="#073819" />
        </View>
      </View>
    </Pressable>
  );
}
