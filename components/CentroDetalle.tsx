import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ResumenCentro } from '../hooks/useCentros';
import { colores, sombraSuave } from '../utils/colores';
import { desdeFechaApi, formatearNumero, haceCuanto, plural } from '../utils/formato';
import { abrirEnMapas } from '../utils/mapas';
import { contarEstados, type Sensor } from '../utils/sensores';
import { BottomSheet } from './BottomSheet';
import { FilaSensor } from './FilaSensor';
import { HojaSensor } from './HojaSensor';

// Detalle de un centro: sus intervenciones pendientes y sus sensores, del más crítico al que funciona bien
// Se muestra a pantalla completa dentro de la pestaña Centros, con la misma barra superior que el detalle
// de una intervención. Tocar un sensor abre su detalle en un bottom sheet.

// Cuadro con la cantidad de sensores en un estado
function Contador({ valor, etiqueta, color }: { valor: number; etiqueta: string; color: string }) {
  return (
    <View className="flex-1 rounded-xl bg-[#eef6f0] p-3">
      <View className="flex-row items-center">
        <View className="mr-1.5 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        <Text className="text-2xl font-extrabold text-[#052e16]">{valor}</Text>
      </View>
      <Text className="mt-0.5 text-xs font-medium text-gray-600">{etiqueta}</Text>
    </View>
  );
}

function Titulo({ texto, detalle = null }: { texto: string; detalle?: string | null }) {
  return (
    <View className="mb-2 mt-6">
      <Text className="text-base font-bold text-[#052e16]" accessibilityRole="header">
        {texto}
      </Text>
      {detalle ? <Text className="text-xs text-gray-600">{detalle}</Text> : null}
    </View>
  );
}

interface CentroDetalleProps {
  resumen: ResumenCentro;
  ahora: number;
  refrescando: boolean;
  onRefrescar: () => void;
  onVolver: () => void;
  onAgregarSensor: () => void;
}

export function CentroDetalle({
  resumen,
  ahora,
  refrescando,
  onRefrescar,
  onVolver,
  onAgregarSensor,
}: CentroDetalleProps) {
  const { centro, sensores, pendientes } = resumen;
  const { ok, fuera, sinDatos, nuevos } = contarEstados(sensores);

  // El sensor elegido se guarda aparte de la visibilidad, así el contenido no desaparece mientras la hoja baja
  const [sensorId, setSensorId] = useState<Sensor['id'] | null>(null);
  const [hojaVisible, setHojaVisible] = useState<boolean>(false);

  // El botón "atrás" de Android vuelve a la lista de centros (o cierra el detalle del sensor)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (hojaVisible) {
        setHojaVisible(false);
      } else {
        onVolver();
      }
      return true;
    });
    return () => sub.remove();
  }, [hojaVisible, onVolver]);

  const nombreSensor = useMemo(() => {
    const mapa = new Map(sensores.map((s) => [String(s.id), s.sensor_name]));
    return (id: Sensor['id'] | null | undefined) =>
      id === null || id === undefined ? null : (mapa.get(String(id)) ?? `Sensor #${id}`);
  }, [sensores]);

  const sensorElegido = sensores.find((s) => String(s.id) === String(sensorId)) ?? null;
  const pendientesDelSensor = sensorElegido
    ? pendientes.filter((i) => String(i.sensor_id) === String(sensorElegido.id))
    : [];

  return (
    <SafeAreaView
      className="flex-1"
      edges={['top']}
      style={{ backgroundColor: colores.encabezado }}>
      {/* Barra superior verde, igual a la del detalle de una intervención */}
      <View
        className="flex-row items-center px-4 py-3.5"
        style={{ backgroundColor: colores.encabezado }}>
        <Pressable
          onPress={onVolver}
          accessibilityRole="button"
          accessibilityLabel="Volver a centros"
          className="mr-3 h-9 w-9 items-center justify-center rounded-full bg-white/20 active:bg-white/30">
          <Ionicons name="arrow-back" size={20} color="#ffffff" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-lg font-bold text-white" numberOfLines={1}>
            {centro.name}
          </Text>
          <Text className="text-xs text-green-100" numberOfLines={1}>
            {centro.area ?? 'Sin zona'}
            {centro.code ? ` · Código ${centro.code}` : ''}
          </Text>
        </View>
      </View>

      <ScrollView
        style={{ backgroundColor: colores.fondo }}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={onRefrescar}
            colors={[colores.verde]}
            tintColor={colores.verde}
          />
        }>
        {/* Resumen del centro */}
        <View className="rounded-2xl bg-white p-4" style={sombraSuave}>
          <View className="flex-row items-center">
            <Ionicons name="hardware-chip-outline" size={16} color={colores.verde} />
            <Text className="ml-1.5 flex-1 text-sm text-gray-600">
              {plural(sensores.length, 'sensor', 'sensores')}
              {nuevos > 0 ? ` · ${plural(nuevos, 'esperando lectura', 'esperando lectura')}` : ''}
            </Text>
            <View
              className={`rounded-full px-2.5 py-1 ${centro.active ? 'bg-green-100' : 'bg-gray-200'}`}>
              <Text
                className={`text-xs font-bold ${centro.active ? 'text-green-800' : 'text-gray-700'}`}>
                {centro.active ? 'Activo' : 'Inactivo'}
              </Text>
            </View>
          </View>
          <View className="mt-3 flex-row gap-2">
            <Contador valor={fuera} etiqueta="Fuera de rango" color={colores.ambar} />
            <Contador valor={sinDatos} etiqueta="Sin transmitir" color={colores.coral} />
            <Contador valor={ok} etiqueta="Funcionando" color={colores.verde} />
          </View>

          {/* desde aquí, el centro actual ya queda seleccionado */}
          <Pressable
            onPress={onAgregarSensor}
            accessibilityRole="button"
            accessibilityLabel={`Agregar sensor a ${centro.name}`}
            className="mt-3 h-11 flex-row items-center justify-center rounded-xl bg-green-700 active:bg-green-800">
            <Ionicons name="add" size={19} color="#ffffff" />
            <Text className="ml-1.5 font-bold text-white">Agregar sensor</Text>
          </Pressable>

          {/* Cómo llegar: abre la app de mapas con las coordenadas del centro */}
          {typeof centro.latitude === 'number' && typeof centro.longitude === 'number' ? (
            <Pressable
              onPress={() => {
                if (typeof centro.latitude === 'number' && typeof centro.longitude === 'number') {
                  abrirEnMapas(centro.latitude, centro.longitude, centro.name).catch(() => {
                    Alert.alert('No se pudo abrir el mapa', 'Revisa que tengas una app de mapas.');
                  });
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${centro.name} en mapas`}
              className="mt-3 h-11 flex-row items-center justify-center rounded-xl bg-green-700 active:bg-green-800">
              <Ionicons name="navigate-outline" size={18} color="#ffffff" />
              <Text className="ml-2 font-bold text-white">Ver Ubicación</Text>
              <Text className="ml-2 text-xs text-green-100">
                {formatearNumero(centro.latitude, 4)}, {formatearNumero(centro.longitude, 4)}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Trabajo pendiente en este centro */}
        <Titulo texto={`Pendientes aquí (${pendientes.length})`} />
        {pendientes.length === 0 ? (
          <View className="flex-row items-center rounded-2xl bg-white p-4" style={sombraSuave}>
            <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-green-100">
              <Ionicons name="checkmark-done" size={20} color={colores.verde} />
            </View>
            <Text className="flex-1 text-sm text-gray-600">
              Este centro no tiene intervenciones abiertas.
            </Text>
          </View>
        ) : (
          pendientes.map((i) => (
            <View
              key={String(i.id)}
              className="mb-3 rounded-2xl border-l-4 bg-white p-4"
              style={[sombraSuave, { borderLeftColor: colores.acento }]}>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <Text className="text-xs font-extrabold uppercase text-green-700">#{i.id}</Text>
                  {i.created_at ? (
                    <Text className="ml-2 text-xs text-gray-500">
                      · {haceCuanto(desdeFechaApi(i.created_at), ahora)}
                    </Text>
                  ) : null}
                </View>
                <View className="rounded-full bg-[#f6fec3] px-2.5 py-0.5">
                  <Text className="text-[11px] font-bold text-[#033d29]">Abierta</Text>
                </View>
              </View>
              <View className="mt-1.5 flex-row items-center">
                <Ionicons name="hardware-chip-outline" size={14} color={colores.verde} />
                <Text className="ml-1.5 text-xs font-semibold text-gray-600">
                  {nombreSensor(i.sensor_id) ?? 'Revisión general del centro'}
                </Text>
              </View>
              {i.reason ? (
                <Text
                  numberOfLines={2}
                  className="mt-2.5 rounded-xl bg-green-50 p-2.5 text-sm text-gray-800">
                  {i.reason}
                </Text>
              ) : null}
              <Text className="mt-2.5 text-xs text-gray-500">Por {i.opened_by ?? 'Panel'}</Text>
            </View>
          ))
        )}

        {/* Sensores del centro */}
        <Titulo texto={`Sensores (${sensores.length})`} />
        {sensores.length === 0 ? (
          <View className="flex-row items-center rounded-2xl bg-white p-4" style={sombraSuave}>
            <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-green-100">
              <Ionicons name="hardware-chip-outline" size={20} color={colores.verde} />
            </View>
            <Text className="flex-1 text-sm text-gray-600">
              Este centro todavía no tiene sensores registrados.
            </Text>
          </View>
        ) : (
          <View className="overflow-hidden rounded-2xl bg-white" style={sombraSuave}>
            {sensores.map((s, indice) => (
              <FilaSensor
                key={String(s.id)}
                sensor={s}
                ahora={ahora}
                ultima={indice === sensores.length - 1}
                onPress={() => {
                  setSensorId(s.id);
                  setHojaVisible(true);
                }}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <BottomSheet
        visible={hojaVisible && sensorElegido !== null}
        onClose={() => setHojaVisible(false)}
        titulo={sensorElegido?.sensor_name ?? null}
        subtitulo={centro.name}>
        {sensorElegido ? (
          <HojaSensor sensor={sensorElegido} pendientes={pendientesDelSensor} ahora={ahora} />
        ) : null}
      </BottomSheet>
    </SafeAreaView>
  );
}
