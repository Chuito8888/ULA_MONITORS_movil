import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet } from '../components/BottomSheet';
import { Boton } from '../components/Boton';
import { Encabezado } from '../components/Encabezado';
import { useSensors } from '../hooks/useSensors';
import type { CreateSensorInput, SensorPosition } from '../hooks/useSensors';
import { useSites } from '../hooks/useSites';
import type { Site, SiteSensor } from '../hooks/useSites';
import { colores, sombraTarjeta } from '../utils/colores';
import { formatearProfundidad } from '../utils/formato';

interface SitesScreenProps {
  token: string | null;
}

interface CampoProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'decimal-pad' | 'numeric';
  maxLength?: number;
}

function Campo({ label, value, onChangeText, keyboardType = 'default', maxLength }: CampoProps) {
  return (
    <View className="mb-3">
      <Text className="mb-1.5 text-sm font-semibold text-brand-dark">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        maxLength={maxLength}
        className="h-12 rounded-xl border border-brand-gray bg-white px-3 text-base text-brand-dark"
        placeholderTextColor="#6b7280"
      />
    </View>
  );
}

function nombreSensor(sensor: SiteSensor): string {
  return sensor.sensor_name ?? sensor.name ?? `Sensor ${sensor.id}`;
}

function numeroDeCampo(value: string): number {
  return Number(value.trim().replace(',', '.'));
}

function ListaCentro({ centro, sensores }: { centro: Site; sensores: SiteSensor[] }) {
  return (
    <View className="mb-4 overflow-hidden rounded-2xl bg-white" style={sombraTarjeta}>
      <View className="flex-row items-center border-b border-brand-gray/70 px-4 py-3">
        <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brand-light/30">
          <Ionicons name="business-outline" size={19} color={colores.brandDark} />
        </View>
        <Text className="flex-1 text-base font-bold text-brand-dark">{centro.name}</Text>
        <Text className="text-xs font-medium text-gray-500">{sensores.length}</Text>
        <Ionicons name="hardware-chip-outline" size={16} color={colores.brand} />
      </View>
      {sensores.length === 0 ? (
        <Text className="px-4 py-3 text-sm text-gray-500">Sin sensores</Text>
      ) : (
        sensores.map((sensor, index) => (
          <View
            key={String(sensor.id)}
            className={`flex-row items-center px-4 py-3 ${
              index < sensores.length - 1 ? 'border-b border-brand-gray/50' : ''
            }`}>
            <Ionicons
              name="hardware-chip-outline"
              size={17}
              color={colores.brand}
              style={{ marginRight: 12 }}
            />
            <View className="flex-1">
              <Text className="font-semibold text-brand-dark">{nombreSensor(sensor)}</Text>
              <Text className="mt-0.5 text-xs text-gray-600">
                {sensor.position ? `${sensor.position} · ` : ''}
                {formatearProfundidad(sensor.depth)} m
                {sensor.oxygen_min !== undefined && sensor.oxygen_max !== undefined
                  ? ` · ${sensor.oxygen_min}–${sensor.oxygen_max} mg/L`
                  : ''}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

export function SitesScreen({ token }: SitesScreenProps) {
  const {
    sites,
    sensors,
    isLoading,
    isLoadingSensors,
    error: sitesError,
    sensorsError,
    fetchSites,
    fetchSensors,
  } = useSites({ token, autoFetch: false });
  const { isSubmitting, error: createError, registerSensor, clearError } = useSensors({ token });
  const [formVisible, setFormVisible] = useState<boolean>(false);
  const [nombre, setNombre] = useState<string>('');
  const [siteId, setSiteId] = useState<string | number | null>(null);
  const [mostrarCentros, setMostrarCentros] = useState<boolean>(false);
  const [position, setPosition] = useState<SensorPosition>('jaula');
  const [depth, setDepth] = useState<string>('');
  const [oxygenMin, setOxygenMin] = useState<string>('');
  const [oxygenMax, setOxygenMax] = useState<string>('');

  useEffect(() => {
    fetchSites();
    fetchSensors();
  }, [fetchSites, fetchSensors]);

  const sensoresPorCentro = useMemo(() => {
    const grupos = new Map<string, SiteSensor[]>();
    for (const centro of sites) {
      const combinados = [
        ...(centro.sensors ?? []),
        ...sensors.filter((sensor) => String(sensor.site_id) === String(centro.id)),
      ];
      grupos.set(
        String(centro.id),
        combinados.filter(
          (sensor, index) =>
            combinados.findIndex((otro) => String(otro.id) === String(sensor.id)) === index
        )
      );
    }
    return grupos;
  }, [sites, sensors]);

  const abrirFormulario = useCallback(() => {
    clearError();
    setNombre('');
    setSiteId(sites.length === 1 ? sites[0].id : null);
    setMostrarCentros(false);
    setPosition('jaula');
    setDepth('');
    setOxygenMin('');
    setOxygenMax('');
    setFormVisible(true);
  }, [clearError, sites]);

  const guardarSensor = useCallback(async () => {
    if (siteId === null) return;
    const parsedDepth = numeroDeCampo(depth);
    const parsedOxygenMin = numeroDeCampo(oxygenMin);
    const parsedOxygenMax = numeroDeCampo(oxygenMax);
    if (!depth.trim() || !oxygenMin.trim() || !oxygenMax.trim()) {
      return;
    }

    const input: CreateSensorInput = {
      site_id: siteId,
      name: nombre,
      position,
      depth: parsedDepth,
      oxygen_min: parsedOxygenMin,
      oxygen_max: parsedOxygenMax,
    };
    const created = await registerSensor(input);
    if (!created) return;

    setFormVisible(false);
    await Promise.all([fetchSites(), fetchSensors()]);
  }, [
    depth,
    fetchSensors,
    fetchSites,
    nombre,
    oxygenMax,
    oxygenMin,
    position,
    registerSensor,
    siteId,
  ]);

  const selectedSite = sites.find((site) => String(site.id) === String(siteId));
  const loadError = sitesError ?? sensorsError;

  return (
    <SafeAreaView className="flex-1" edges={['left', 'right', 'bottom']}>
      <View className="flex-1" style={{ backgroundColor: colores.fondo }}>
        <Encabezado titulo="Centros" />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          {loadError ? (
            <Pressable
              onPress={() => {
                fetchSites();
                fetchSensors();
              }}
              accessibilityRole="button"
              className="mb-4 flex-row items-center rounded-xl border border-red-300 bg-red-50 p-3">
              <Ionicons name="alert-circle" size={20} color={colores.peligro} />
              <Text className="ml-2 flex-1 text-sm text-red-700">
                {loadError.message} Toca para reintentar.
              </Text>
            </Pressable>
          ) : null}
          {isLoading && sites.length === 0 ? (
            <ActivityIndicator className="mt-8" color={colores.brand} />
          ) : sites.length === 0 ? (
            <Text className="mt-8 text-center text-sm text-gray-600">
              No hay centros disponibles.
            </Text>
          ) : (
            sites.map((site) => (
              <ListaCentro
                key={String(site.id)}
                centro={site}
                sensores={sensoresPorCentro.get(String(site.id)) ?? []}
              />
            ))
          )}
          {isLoadingSensors && sensors.length === 0 ? (
            <ActivityIndicator className="mt-2" color={colores.brand} />
          ) : null}
        </ScrollView>

        <Pressable
          onPress={abrirFormulario}
          accessibilityRole="button"
          accessibilityLabel="Agregar sensor"
          className="absolute bottom-6 right-5 h-14 w-14 items-center justify-center rounded-full bg-brand shadow-lg active:bg-brand-dark"
          style={sombraTarjeta}>
          <Ionicons name="add" size={30} color={colores.blanco} />
        </Pressable>
      </View>

      <BottomSheet
        visible={formVisible}
        onClose={() => setFormVisible(false)}
        titulo="Nuevo sensor">
        <KeyboardAvoidingView behavior="padding">
          <View className="px-2 pb-2">
            <Campo label="Nombre" value={nombre} onChangeText={setNombre} maxLength={80} />

            <Text className="mb-1.5 text-sm font-semibold text-brand-dark">Centro</Text>
            <Pressable
              onPress={() => setMostrarCentros((visible) => !visible)}
              accessibilityRole="button"
              className="mb-3 h-12 flex-row items-center justify-between rounded-xl border border-brand-gray bg-white px-3">
              <Text className={selectedSite ? 'text-brand-dark' : 'text-gray-500'}>
                {selectedSite?.name ?? 'Seleccionar centro'}
              </Text>
              <Ionicons
                name={mostrarCentros ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colores.brand}
              />
            </Pressable>
            {mostrarCentros ? (
              <View className="mb-3 overflow-hidden rounded-xl border border-brand-gray">
                {sites.map((site) => (
                  <Pressable
                    key={String(site.id)}
                    onPress={() => {
                      setSiteId(site.id);
                      setMostrarCentros(false);
                    }}
                    className="flex-row items-center justify-between border-b border-brand-gray/60 bg-white px-3 py-3">
                    <Text className="text-brand-dark">{site.name}</Text>
                    {String(site.id) === String(siteId) ? (
                      <Ionicons name="checkmark" size={18} color={colores.brand} />
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text className="mb-1.5 text-sm font-semibold text-brand-dark">Ubicación</Text>
            <View className="mb-3 flex-row rounded-xl bg-brand-gray/50 p-1">
              {(['jaula', 'ponton'] as const).map((value) => (
                <Pressable
                  key={value}
                  onPress={() => setPosition(value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: position === value }}
                  className={`flex-1 items-center rounded-lg py-2.5 ${
                    position === value ? 'bg-brand' : ''
                  }`}>
                  <Text
                    className={`font-semibold ${
                      position === value ? 'text-white' : 'text-brand-dark'
                    }`}>
                    {value === 'jaula' ? 'Jaula' : 'Pontón'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Campo
              label="Profundidad (m)"
              value={depth}
              onChangeText={setDepth}
              keyboardType="decimal-pad"
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Campo
                  label="Oxígeno mín. (mg/L)"
                  value={oxygenMin}
                  onChangeText={setOxygenMin}
                  keyboardType="decimal-pad"
                />
              </View>
              <View className="flex-1">
                <Campo
                  label="Oxígeno máx. (mg/L)"
                  value={oxygenMax}
                  onChangeText={setOxygenMax}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            {sites.length === 0 ? (
              <Text className="mb-3 text-sm text-red-700">
                No hay centros para asignar el sensor.
              </Text>
            ) : null}
            {createError ? (
              <View className="mb-3 flex-row items-start rounded-xl border border-red-300 bg-red-50 p-3">
                <Ionicons name="alert-circle" size={18} color={colores.peligro} />
                <Text className="ml-2 flex-1 text-sm text-red-700">{createError.message}</Text>
              </View>
            ) : null}
            <Boton
              titulo="Crear sensor"
              icono="add"
              onPress={guardarSensor}
              cargando={isSubmitting}
              deshabilitado={
                !nombre.trim() ||
                siteId === null ||
                !depth.trim() ||
                !oxygenMin.trim() ||
                !oxygenMax.trim() ||
                sites.length === 0
              }
            />
          </View>
        </KeyboardAvoidingView>
      </BottomSheet>
    </SafeAreaView>
  );
}
