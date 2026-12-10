import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CentroDetalle } from '../components/CentroDetalle';
import { Encabezado } from '../components/Encabezado';
import { TarjetaCentro } from '../components/TarjetaCentro';
import { type ResumenCentro, useCentros } from '../hooks/useCentros';
import { colores } from '../utils/colores';
import { haceCuanto, normalizar, plural } from '../utils/formato';

// Pantalla de Centros del técnico: todos los centros de cultivo, del que tiene más intervenciones
// pendientes al que tiene menos. Tocar un centro muestra sus pendientes y sus sensores.
// Todos los datos salen de la API (ver hooks/useCentros.ts).
// El registro de sensores nuevos queda para el tercer avance.

// Mientras la pestaña está abierta se vuelve a consultar la API cada 60 s
const REFRESCO_MS = 60 * 1000;
// Cada 30 s se redibujan los "hace X min"
const RELOJ_MS = 30 * 1000;

export function SitesScreen() {
  const { resumen, cargando, error, actualizado, recargar } = useCentros();
  const [busqueda, setBusqueda] = useState<string>('');
  const [refrescando, setRefrescando] = useState<boolean>(false);
  const [centroId, setCentroId] = useState<ResumenCentro['centro']['id'] | null>(null);
  const [ahora, setAhora] = useState<number>(() => Date.now());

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
  const subtitulo = cargando
    ? 'Cargando centros…'
    : `${plural(resumen.length, 'centro')} · ${conAlertas} con alertas` +
      (actualizado
        ? ` · actualizado ${haceCuanto(actualizado, Math.max(ahora, actualizado.getTime()))}`
        : '');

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

  return (
    <View className="flex-1" style={{ backgroundColor: colores.fondo }}>
      <Encabezado titulo="Centros" subtitulo={subtitulo}>
        {/* Buscador por nombre o zona */}
        <View className="h-11 flex-row items-center rounded-full bg-white/15 px-4">
          <Ionicons name="search" size={18} color="#dcfce7" />
          <TextInput
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Buscar centro o zona"
            placeholderTextColor="rgba(220, 252, 231, 0.7)"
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
              Ordenados de más a menos intervenciones pendientes
            </Text>
          ) : undefined
        }
        ListEmptyComponent={vacio}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 28, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={alDeslizar}
            colors={[colores.verde]}
            tintColor={colores.verde}
          />
        }
      />
    </View>
  );
}
