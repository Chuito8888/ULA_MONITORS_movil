import React, { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { HISTORIAL_HORAS, type Medicion } from '../hooks/useHistorialSensor';
import { colores } from '../utils/colores';
import { desdeFechaApi, formatearNumero } from '../utils/formato';

// Gráfico de barras del oxígeno de un sensor en las últimas 24 horas, una barra por hora (promedio)
// La franja verde clara es el rango aceptable del sensor: las barras fuera de ella se pintan en ámbar
// Hecho con Views para no agregar librerías de gráficos

const ALTO = 96;
const HORA_MS = 60 * 60 * 1000;

interface GraficoOxigenoProps {
  mediciones: Medicion[];
  min: number;
  max: number;
  ahora: number;
  cargando: boolean;
  error: string | null;
}

export function GraficoOxigeno({
  mediciones,
  min,
  max,
  ahora,
  cargando,
  error,
}: GraficoOxigenoProps) {
  const { horas, valores } = useMemo(() => {
    const inicio = ahora - HISTORIAL_HORAS * HORA_MS;
    const sumas = Array.from({ length: HISTORIAL_HORAS }, () => ({ suma: 0, cantidad: 0 }));
    const todos: number[] = [];
    for (const m of mediciones) {
      if (m.oxygen === null || m.oxygen === undefined) continue;
      const indice = Math.floor((desdeFechaApi(m.timestamp).getTime() - inicio) / HORA_MS);
      if (indice < 0 || indice >= HISTORIAL_HORAS) continue;
      sumas[indice].suma += m.oxygen;
      sumas[indice].cantidad += 1;
      todos.push(m.oxygen);
    }
    return {
      horas: sumas.map((h) => (h.cantidad > 0 ? h.suma / h.cantidad : null)),
      valores: todos,
    };
  }, [mediciones, ahora]);

  if (cargando) {
    return (
      <View className="items-center py-6">
        <ActivityIndicator color={colores.verde} />
        <Text className="mt-2 text-xs text-gray-500">Cargando lecturas…</Text>
      </View>
    );
  }
  if (error) {
    return <Text className="py-4 text-sm text-red-700">{error}</Text>;
  }
  if (valores.length === 0) {
    return (
      <Text className="py-4 text-sm text-gray-500">
        Sin lecturas en las últimas {HISTORIAL_HORAS} horas.
      </Text>
    );
  }

  const tope = Math.max(max + 2, ...valores) * 1.05;
  const alto = (v: number) => Math.max(2, (v / tope) * ALTO);
  const bottomMin = Math.max(0, Math.min(ALTO, (min / tope) * ALTO));
  const topMax = Math.max(0, Math.min(ALTO, (max / tope) * ALTO));
  const altoRango = Math.max(0, topMax - bottomMin);

  const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;
  const horasConDatos = horas.filter((v) => v !== null) as number[];
  const horasFuera = horasConDatos.filter((v) => v < min || v > max).length;

  return (
    <View>
      {/* Cabecera compacta con leyenda + rango explícito */}
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center">
            <View
              className="mr-1.5 h-2.5 w-4 rounded-sm border border-emerald-600 bg-emerald-100"
            />
            <Text className="text-[11px] text-gray-600">
              Rango ({formatearNumero(min)}–{formatearNumero(max)} mg/L)
            </Text>
          </View>
          <View className="flex-row items-center">
            <View
              className="mr-1.5 h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: colores.ambar }}
            />
            <Text className="text-[11px] text-gray-600">Fuera</Text>
          </View>
        </View>
      </View>

      {/* Área del gráfico con líneas de umbral y etiquetas en el borde */}
      <View className="flex-row items-end">
        <View style={{ height: ALTO }} className="relative flex-1 justify-end">
          {/* Franja del rango aceptable */}
          <View
            pointerEvents="none"
            className="absolute left-0 right-0 rounded bg-emerald-100/70"
            style={{ bottom: bottomMin, height: altoRango }}
          />

          {/* Línea límite superior (max) */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: topMax,
              borderTopWidth: 1,
              borderStyle: 'dashed',
              borderColor: '#059669',
            }}
          />

          {/* Línea límite inferior (min) */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: bottomMin,
              borderTopWidth: 1,
              borderStyle: 'dashed',
              borderColor: '#059669',
            }}
          />

          {/* Barras por hora */}
          <View className="flex-row items-end" style={{ height: ALTO }}>
            {horas.map((valor, indice) => (
              <View
                key={indice}
                className="flex-1 items-center justify-end"
                style={{ height: ALTO }}
              >
                {valor === null ? (
                  <View className="w-1 rounded-full bg-gray-300" style={{ height: 2 }} />
                ) : (
                  <View
                    className="rounded-t"
                    style={{
                      width: '70%',
                      height: alto(valor),
                      backgroundColor:
                        valor < min || valor > max ? colores.ambar : colores.verde,
                    }}
                  />
                )}
              </View>
            ))}
          </View>
        </View>

        {/* Columna lateral mínima con los valores exactos de min y max */}
        <View style={{ height: ALTO }} className="ml-2 justify-between py-0.5">
          <Text className="text-[10px] font-semibold text-emerald-800">
            {formatearNumero(max)}
          </Text>
          <Text className="text-[10px] font-semibold text-emerald-800">
            {formatearNumero(min)}
          </Text>
        </View>
      </View>

      {/* Eje temporal */}
      <View className="mt-1 flex-row justify-between pr-7">
        <Text className="text-[10px] text-gray-500">hace {HISTORIAL_HORAS} h</Text>
        <Text className="text-[10px] text-gray-500">hace {HISTORIAL_HORAS / 2} h</Text>
        <Text className="text-[10px] text-gray-500">ahora</Text>
      </View>

      {/* Resumen del período (igual que antes) */}
      <View className="mt-3 flex-row justify-between">
        <View>
          <Text className="text-[10px] uppercase text-gray-500">Mínimo</Text>
          <Text className="text-sm font-bold text-[#052e16]">
            {formatearNumero(Math.min(...valores))}
          </Text>
        </View>
        <View>
          <Text className="text-[10px] uppercase text-gray-500">Promedio</Text>
          <Text className="text-sm font-bold text-[#052e16]">
            {formatearNumero(promedio)}
          </Text>
        </View>
        <View>
          <Text className="text-[10px] uppercase text-gray-500">Máximo</Text>
          <Text className="text-sm font-bold text-[#052e16]">
            {formatearNumero(Math.max(...valores))}
          </Text>
        </View>
        <View>
          <Text className="text-[10px] uppercase text-gray-500">Horas fuera</Text>
          <Text
            className="text-sm font-bold"
            style={{ color: horasFuera > 0 ? '#855c00' : colores.verdeOscuro }}
          >
            {horasFuera} de {horasConDatos.length}
          </Text>
        </View>
      </View>
      <Text className="mt-2 text-[11px] text-gray-500">
        {valores.length} lecturas · promedios por hora en mg/L
      </Text>
    </View>
  );
}
