import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Boton } from '../components/Boton';
import { CentroDetalle } from '../components/CentroDetalle';
import { Encabezado } from '../components/Encabezado';
import { TarjetaCentro } from '../components/TarjetaCentro';
import { type ResumenCentro, useCentros } from '../hooks/useCentros';
import { useSensors } from '../hooks/useSensors';
import type { CreateSensorInput, SensorPosition } from '../hooks/useSensors';
import { colores, sombraSuave } from '../utils/colores';
import { haceCuanto, normalizar, plural } from '../utils/formato';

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
      <Text className="mb-1.5 text-sm font-semibold text-[#052e16]">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        maxLength={maxLength}
        className="h-12 rounded-xl border border-gray-200 bg-white px-3 text-base text-[#052e16]"
        placeholderTextColor="#6b7280"
      />
    </View>
  );
}

function numeroDeCampo(value: string): number {
  return Number(value.trim().replace(',', '.'));
}

// Mientras la pestaña está abierta se vuelve a consultar la API cada 60 s
const REFRESCO_MS = 60 * 1000;
// Cada 30 s se redibujan los "hace X min"
const RELOJ_MS = 30 * 1000;

export function SitesScreen({ token }: SitesScreenProps) {
  const { resumen, cargando, error, actualizado, recargar } = useCentros();
  const { isSubmitting, error: createError, registerSensor, clearError } = useSensors({ token });
  const [busqueda, setBusqueda] = useState<string>('');
  const [refrescando, setRefrescando] = useState<boolean>(false);
  const [centroId, setCentroId] = useState<ResumenCentro['centro']['id'] | null>(null);
  const [ahora, setAhora] = useState<number>(() => Date.now());
  const [formVisible, setFormVisible] = useState<boolean>(false);
  const [nombre, setNombre] = useState<string>('');
  const [siteId, setSiteId] = useState<string | number | null>(null);
  const [mostrarCentros, setMostrarCentros] = useState<boolean>(false);
  const [position, setPosition] = useState<SensorPosition>('jaula');
  const [depth, setDepth] = useState<string>('');
  const [oxygenMin, setOxygenMin] = useState<string>('');
  const [oxygenMax, setOxygenMax] = useState<string>('');
  const centros = useMemo(() => resumen.map(({ centro }) => centro), [resumen]);

  // Al entrar a la pestaña se recarga, y mientras siga abierta se refresca sola
  useFocusEffect(
    useCallback(() => {
      recargar();
      const intervalo = setInterval(recargar, REFRESCO_MS);
      return () => clearInterval(intervalo);
    }, [recargar])
  );

  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), RELOJ_MS);
    return () => clearInterval(reloj);
  }, []);

  const alDeslizar = useCallback(async () => {
    setRefrescando(true);
    await recargar();
    setRefrescando(false);
  }, [recargar]);

  const visibles = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    if (!texto) return resumen;
    return resumen.filter(
      (r) => normalizar(r.centro.name).includes(texto) || normalizar(r.centro.area).includes(texto)
    );
  }, [resumen, busqueda]);

  const volver = useCallback(() => setCentroId(null), []);
  const abrirFormulario = useCallback(() => {
    clearError();
    setNombre('');
    setSiteId(centros.length === 1 ? centros[0].id : null);
    setMostrarCentros(false);
    setPosition('jaula');
    setDepth('');
    setOxygenMin('');
    setOxygenMax('');
    setFormVisible(true);
  }, [clearError, centros]);

  const guardarSensor = useCallback(async () => {
    if (siteId === null) return;

    const input: CreateSensorInput = {
      site_id: siteId,
      name: nombre,
      position,
      depth: numeroDeCampo(depth),
      oxygen_min: numeroDeCampo(oxygenMin),
      oxygen_max: numeroDeCampo(oxygenMax),
    };
    const created = await registerSensor(input);
    if (created) setFormVisible(false);
  }, [depth, nombre, oxygenMax, oxygenMin, position, registerSensor, siteId]);

  // Detalle de un centro (se busca en el resumen actual, así se actualiza al recargar)
  const elegido =
    centroId === null
      ? null
      : (resumen.find((r) => String(r.centro.id) === String(centroId)) ?? null);
  if (elegido) {
    return (
      <CentroDetalle
        resumen={elegido}
        ahora={ahora}
        refrescando={refrescando}
        onRefrescar={alDeslizar}
        onVolver={volver}
      />
    );
  }

  const conAlertas = resumen.filter((r) => r.centro.active && r.problemas > 0).length;

  let vacio: React.ReactElement;
  if (cargando) {
    vacio = (
      <View className="flex-1 items-center justify-center py-12">
        <ActivityIndicator size="large" color={colores.verde} />
        <Text className="mt-3 text-sm font-medium text-gray-600">Cargando centros…</Text>
      </View>
    );
  } else if (error) {
    vacio = (
      <View className="flex-1 items-center justify-center px-6 py-12">
        <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-red-100">
          <Ionicons name="cloud-offline-outline" size={28} color="#dc2626" />
        </View>
        <Text className="text-center text-lg font-bold text-[#052e16]">No se pudieron cargar</Text>
        <Text className="mt-1 text-center text-sm text-gray-600">{error}</Text>
        <Pressable onPress={alDeslizar} className="mt-4 rounded-xl bg-green-700 px-5 py-2.5">
          <Text className="font-bold text-white">Reintentar</Text>
        </Pressable>
      </View>
    );
  } else {
    vacio = (
      <View className="flex-1 items-center justify-center px-6 py-12">
        <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-green-100">
          <Ionicons name="search-outline" size={28} color={colores.verde} />
        </View>
        <Text className="text-center text-lg font-bold text-[#052e16]">
          No hay centros que coincidan
        </Text>
        <Text className="mt-1 text-center text-sm text-gray-600">
          {busqueda ? `Nada coincide con «${busqueda}».` : 'Todavía no hay centros registrados.'}
        </Text>
        {busqueda ? (
          <Pressable
            onPress={() => setBusqueda('')}
            className="mt-4 rounded-xl border border-green-600 bg-white px-5 py-2.5">
            <Text className="font-bold text-green-700">Limpiar búsqueda</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const centroSeleccionado = centros.find((centro) => String(centro.id) === String(siteId));

  return (
    <View className="flex-1" style={{ backgroundColor: colores.fondo }}>
      <Encabezado titulo="Centros">
        <View className="h-11 flex-row items-center rounded-full bg-white/25 px-4">
          <Ionicons name="search" size={18} color="#f3f6f4" />
          <TextInput
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar centro o zona"
            placeholderTextColor="rgba(235, 245, 238, 1)"
            returnKeyType="search"
            autoCorrect={false}
            className="ml-2 h-11 flex-1 text-base text-white"
          />
          {busqueda ? (
            <Pressable
              onPress={() => setBusqueda('')}
              hitSlop={10}
              accessibilityLabel="Borrar búsqueda">
              <Ionicons name="close-circle" size={18} color="#dcfce7" />
            </Pressable>
          ) : null}
        </View>
      </Encabezado>

      <FlatList
        data={cargando || error ? [] : visibles}
        keyExtractor={(r) => String(r.centro.id)}
        renderItem={({ item }) => (
          <TarjetaCentro resumen={item} onPress={() => setCentroId(item.centro.id)} />
        )}
        ListHeaderComponent={
          !cargando && !error && visibles.length > 0 ? (
            <Text className="mb-2 text-xs font-medium text-gray-600">
              {plural(visibles.length, 'centro')}
              {conAlertas > 0 ? ` · ${plural(conAlertas, 'con alerta', 'con alertas')}` : ''}
              {actualizado ? ` · Actualizado ${haceCuanto(actualizado, ahora)}` : ''}
            </Text>
          ) : undefined
        }
        ListEmptyComponent={vacio}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 100, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={alDeslizar}
            colors={[colores.verde]}
            tintColor={colores.verde}
          />
        }
      />

      <Pressable
        onPress={abrirFormulario}
        accessibilityRole="button"
        accessibilityLabel="Agregar sensor"
        className="absolute bottom-6 right-5 h-14 w-14 items-center justify-center rounded-full bg-green-700 shadow-lg active:bg-green-800"
        style={sombraSuave}>
        <Ionicons name="add" size={30} color={colores.blanco} />
      </Pressable>

      <BottomSheet
        visible={formVisible}
        onClose={() => setFormVisible(false)}
        titulo="Nuevo sensor">
        <KeyboardAvoidingView behavior="padding">
          <View className="px-2 pb-2">
            <Campo label="Nombre" value={nombre} onChangeText={setNombre} maxLength={80} />

            <Text className="mb-1.5 text-sm font-semibold text-[#052e16]">Centro</Text>
            <Pressable
              onPress={() => setMostrarCentros((visible) => !visible)}
              accessibilityRole="button"
              className="mb-3 h-12 flex-row items-center justify-between rounded-xl border border-gray-200 bg-white px-3">
              <Text className={centroSeleccionado ? 'text-[#052e16]' : 'text-gray-500'}>
                {centroSeleccionado?.name ?? 'Seleccionar centro'}
              </Text>
              <Ionicons
                name={mostrarCentros ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colores.verde}
              />
            </Pressable>
            {mostrarCentros ? (
              <View className="mb-3 overflow-hidden rounded-xl border border-gray-200">
                {centros.map((centro) => (
                  <Pressable
                    key={String(centro.id)}
                    onPress={() => {
                      setSiteId(centro.id);
                      setMostrarCentros(false);
                    }}
                    className="flex-row items-center justify-between border-b border-gray-100 bg-white px-3 py-3">
                    <Text className="text-[#052e16]">{centro.name}</Text>
                    {String(centro.id) === String(siteId) ? (
                      <Ionicons name="checkmark" size={18} color={colores.verde} />
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Text className="mb-1.5 text-sm font-semibold text-[#052e16]">Ubicación</Text>
            <View className="mb-3 flex-row rounded-xl bg-gray-100 p-1">
              {(['jaula', 'ponton'] as const).map((value) => (
                <Pressable
                  key={value}
                  onPress={() => setPosition(value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: position === value }}
                  className={`flex-1 items-center rounded-lg py-2.5 ${
                    position === value ? 'bg-green-700' : ''
                  }`}>
                  <Text
                    className={`font-semibold ${
                      position === value ? 'text-white' : 'text-[#052e16]'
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

            {centros.length === 0 ? (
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
                centros.length === 0
              }
            />
          </View>
        </KeyboardAvoidingView>
      </BottomSheet>
    </View>
  );
}
