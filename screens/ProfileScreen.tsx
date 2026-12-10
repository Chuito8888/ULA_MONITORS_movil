import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { BottomSheet } from '../components/BottomSheet';
import { Boton } from '../components/Boton';
import { Encabezado } from '../components/Encabezado';
import { type IntervencionCerrada, useJornada } from '../context/JornadaContext';
import type { TechnicianTabParamList } from '../types/navigation';
import { colores, sombraTarjeta } from '../utils/colores';
import {
  desdeFechaApi,
  formatearFechaHora,
  formatearHora,
  formatearProfundidad,
  haceCuanto,
  iconoResultado,
  iniciales,
  nombreResultado,
  type NombreIcono,
  VALORES_RESULTADO,
} from '../utils/formato';

// Pantalla de Perfil del técnico: quién inició sesión, lo que hizo en su jornada y el cierre de sesión
// Todos los datos salen de la API (ver context/JornadaContext.tsx)
// La confirmación para salir y el detalle de cada cierre se muestran en bottom sheets

// Mientras el perfil está abierto se vuelve a consultar la API cada 60 s
const REFRESCO_MS = 60 * 1000;
// Cada 30 s se redibuja el "Actualizado hace X min"
const RELOJ_MS = 30 * 1000;

interface ProfileScreenProps {
  onLogout: () => Promise<void> | void;
}

interface EstadisticaProps {
  valor: number | null;
  etiqueta: string;
  icono: NombreIcono;
  cargando: boolean;
  // Si se pasa, la tarjeta se puede tocar
  onPress?: () => void;
  etiquetaAccion?: string;
}

function Estadistica({
  valor,
  etiqueta,
  icono,
  cargando,
  onPress,
  etiquetaAccion,
}: EstadisticaProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? etiquetaAccion : undefined}
      className={`flex-1 rounded-2xl bg-white p-3 ${onPress ? 'active:bg-brand-gray/40' : ''}`}
      style={sombraTarjeta}>
      <View className="flex-row items-center justify-between">
        <Ionicons name={icono} size={20} color={colores.brand} />
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colores.brandLight} /> : null}
      </View>
      {cargando && valor === null ? (
        <ActivityIndicator
          style={{ marginTop: 8, alignSelf: 'flex-start' }}
          color={colores.brand}
        />
      ) : (
        <Text className="mt-1 text-2xl font-extrabold text-brand-dark">{valor ?? '—'}</Text>
      )}
      <Text className="text-xs font-medium text-gray-600">{etiqueta}</Text>
    </Pressable>
  );
}

interface FilaProps {
  icono: NombreIcono;
  titulo: string;
  detalle: string;
  ultima: boolean;
  onPress?: () => void;
}

// Fila de una lista simple (cerradas o sensores registrados)
function Fila({ icono, titulo, detalle, ultima, onPress }: FilaProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className={`flex-row items-center px-4 py-3 ${ultima ? '' : 'border-b border-brand-gray/70'} ${onPress ? 'active:bg-brand-gray/30' : ''}`}>
      <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brand-light/30">
        <Ionicons name={icono} size={18} color={colores.brandDark} />
      </View>
      <View className="flex-1">
        <Text className="text-base font-bold text-brand-dark">{titulo}</Text>
        <Text className="text-sm text-gray-600">{detalle}</Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colores.brandLight} /> : null}
    </Pressable>
  );
}

// Cuántas intervenciones de la jornada terminaron con cada resultado
function ResumenResultados({ cerradas }: { cerradas: IntervencionCerrada[] }) {
  const conteo = VALORES_RESULTADO.map((valor) => ({
    valor,
    cantidad: cerradas.filter((i) => i.outcome === valor).length,
  }));

  return (
    <View className="rounded-2xl bg-white px-4 py-2" style={sombraTarjeta}>
      {conteo.map(({ valor, cantidad }) => {
        const porcentaje = cerradas.length > 0 ? (cantidad / cerradas.length) * 100 : 0;
        return (
          <View key={valor} className="py-2">
            <View className="flex-row items-center">
              <Ionicons name={iconoResultado(valor)} size={16} color={colores.brandDark} />
              <Text className="ml-2 flex-1 text-sm font-medium text-brand-dark">
                {nombreResultado(valor)}
              </Text>
              <Text className="text-sm font-bold text-brand-dark">{cantidad}</Text>
            </View>
            <View className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-light/30">
              <View className="h-2 rounded-full bg-brand" style={{ width: `${porcentaje}%` }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Una línea "etiqueta: valor" del detalle de una intervención
function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View className="border-b border-brand-gray/70 py-2.5">
      <Text className="text-xs font-semibold uppercase text-gray-500">{etiqueta}</Text>
      <Text className="mt-0.5 text-base text-brand-dark">{valor}</Text>
    </View>
  );
}

export function ProfileScreen({ onLogout }: ProfileScreenProps) {
  const {
    usuario,
    venceSesion,
    cerradas,
    sensoresRegistrados,
    pendientes,
    nombreCentro,
    nombreSensor,
    cargando,
    error,
    actualizado,
    recargar,
  } = useJornada();
  const navigation = useNavigation<BottomTabNavigationProp<TechnicianTabParamList>>();
  const [confirmarSalida, setConfirmarSalida] = useState<boolean>(false);
  const [refrescando, setRefrescando] = useState<boolean>(false);
  // Intervención cuyo detalle se muestra (se conserva al cerrar, para que no se vacíe durante la animación)
  const [detalle, setDetalle] = useState<IntervencionCerrada | null>(null);
  const [detalleVisible, setDetalleVisible] = useState<boolean>(false);
  const [ahora, setAhora] = useState<number>(() => Date.now());

  // Al entrar al perfil se recarga, y mientras siga abierto se refresca solo
  useFocusEffect(
    useCallback(() => {
      recargar();
      const intervalo = setInterval(recargar, REFRESCO_MS);
      return () => clearInterval(intervalo);
    }, [recargar])
  );

  // Reloj para que "Actualizado hace X min" no quede congelado
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), RELOJ_MS);
    return () => clearInterval(reloj);
  }, []);

  const alDeslizar = useCallback(async () => {
    setRefrescando(true);
    await recargar();
    setRefrescando(false);
  }, [recargar]);

  // Si "ahora" quedó atrás de la última consulta, se usa la hora de la consulta
  const textoActualizado = useMemo(
    () =>
      actualizado
        ? `Actualizado ${haceCuanto(actualizado, Math.max(ahora, actualizado.getTime()))}`
        : null,
    [actualizado, ahora]
  );

  const sensorDetalle = detalle ? nombreSensor(detalle.sensor_id) : null;

  return (
    <View className="flex-1" style={{ backgroundColor: colores.fondo }}>
      <Encabezado titulo="Mi perfil">
        <View className="flex-row items-center">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-gray">
            <Text className="text-2xl font-extrabold text-brand-dark">{iniciales(usuario)}</Text>
          </View>
          <View className="ml-4 flex-1">
            <Text className="text-xl font-bold text-white" numberOfLines={1}>
              {usuario ?? 'Técnico'}
            </Text>
            {venceSesion ? (
              <Text className="mt-1.5 text-xs text-brand-light">
                La sesión vence a las {formatearHora(venceSesion)}
              </Text>
            ) : null}
          </View>
        </View>
      </Encabezado>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={alDeslizar}
            colors={[colores.brand]}
            tintColor={colores.brand}
          />
        }>
        {error ? (
          <Pressable
            onPress={recargar}
            accessibilityRole="button"
            className="mb-4 flex-row items-center rounded-xl border border-red-300 bg-red-50 p-3">
            <Ionicons name="alert-circle" size={20} color={colores.peligro} />
            <Text className="ml-2 flex-1 text-sm text-red-700">{error} Toca para reintentar.</Text>
          </Pressable>
        ) : null}

        <View className="mb-2 flex-row items-baseline justify-between">
          <Text className="text-base font-bold text-brand-dark">Mi jornada</Text>
          {textoActualizado ? (
            <Text className="text-xs text-gray-600">{textoActualizado}</Text>
          ) : null}
        </View>
        <View className="flex-row gap-2">
          <Estadistica
            valor={cargando ? null : cerradas.length}
            etiqueta="Cerradas"
            icono="checkmark-done-outline"
            cargando={cargando}
          />
          <Estadistica
            valor={sensoresRegistrados.length}
            etiqueta="Sensores nuevos"
            icono="hardware-chip-outline"
            cargando={false}
          />
          <Estadistica
            valor={pendientes}
            etiqueta="Pendientes"
            icono="clipboard-outline"
            cargando={cargando}
            onPress={() => navigation.navigate('Interventions')}
            etiquetaAccion="Ver intervenciones pendientes"
          />
        </View>

        {!cargando && cerradas.length > 0 ? (
          <>
            <Text className="mb-2 mt-6 text-base font-bold text-brand-dark">
              Resultados de tu jornada
            </Text>
            <ResumenResultados cerradas={cerradas} />
          </>
        ) : null}

        <Text className="mb-2 mt-6 text-base font-bold text-brand-dark">
          Cerradas en tu jornada
        </Text>
        <View className="overflow-hidden rounded-2xl bg-white" style={sombraTarjeta}>
          {cargando ? (
            <ActivityIndicator style={{ padding: 16 }} color={colores.brand} />
          ) : cerradas.length === 0 ? (
            <Text className="p-4 text-sm text-gray-500">
              Todavía no cierras intervenciones en esta jornada.
            </Text>
          ) : (
            cerradas.map((i, indice) => (
              <Fila
                key={String(i.id)}
                icono={iconoResultado(i.outcome)}
                titulo={`#${i.id} · ${nombreCentro(i.site_id)}`}
                detalle={`${nombreResultado(i.outcome)} · ${i.closed_at ? formatearHora(desdeFechaApi(i.closed_at)) : ''}`}
                ultima={indice === cerradas.length - 1}
                onPress={() => {
                  setDetalle(i);
                  setDetalleVisible(true);
                }}
              />
            ))
          )}
        </View>

        {sensoresRegistrados.length > 0 ? (
          <>
            <Text className="mb-2 mt-6 text-base font-bold text-brand-dark">
              Sensores que registraste
            </Text>
            <View className="overflow-hidden rounded-2xl bg-white" style={sombraTarjeta}>
              {sensoresRegistrados.map((s, indice) => (
                <Fila
                  key={String(s.id)}
                  icono="hardware-chip-outline"
                  titulo={s.sensor_name}
                  detalle={`${nombreCentro(s.site_id)} · ${formatearProfundidad(s.depth)} m`}
                  ultima={indice === sensoresRegistrados.length - 1}
                />
              ))}
            </View>
          </>
        ) : null}

        <Boton
          titulo="Cerrar sesión"
          icono="log-out-outline"
          variante="peligroSuave"
          className="mt-8"
          onPress={() => setConfirmarSalida(true)}
        />

        <Text className="mt-6 text-center text-xs leading-5 text-gray-500">
          ULA Monitor · Tecnologías Web y Móviles{'\n'}
          Conectado al servidor de ULA Monitors
        </Text>
      </ScrollView>

      {/* Detalle de una intervención cerrada, con los datos que entrega la API */}
      <BottomSheet
        visible={detalleVisible}
        onClose={() => setDetalleVisible(false)}
        titulo={detalle ? `Intervención #${detalle.id}` : null}
        subtitulo={detalle ? nombreCentro(detalle.site_id) : null}>
        {detalle ? (
          <View className="px-2 pb-2">
            <View className="mb-1 flex-row items-center self-start rounded-full bg-brand-light/30 px-3 py-1.5">
              <Ionicons
                name={iconoResultado(detalle.outcome)}
                size={15}
                color={colores.brandDark}
              />
              <Text className="ml-1.5 text-sm font-semibold text-brand-dark">
                {nombreResultado(detalle.outcome)}
              </Text>
            </View>
            <Dato etiqueta="Sensor" valor={sensorDetalle ?? 'Sin sensor asociado'} />
            <Dato etiqueta="Motivo" valor={detalle.reason?.trim() || 'Sin motivo indicado'} />
            <Dato etiqueta="Abierta por" valor={detalle.opened_by ?? '—'} />
            <Dato etiqueta="Abierta" valor={formatearFechaHora(detalle.created_at)} />
            <Dato etiqueta="Cerrada" valor={formatearFechaHora(detalle.closed_at)} />
            <Dato etiqueta="Notas de cierre" valor={detalle.outcome_notes?.trim() || 'Sin notas'} />
            <Boton
              titulo="Listo"
              variante="secundario"
              className="mt-4"
              onPress={() => setDetalleVisible(false)}
            />
          </View>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={confirmarSalida}
        onClose={() => setConfirmarSalida(false)}
        titulo="¿Cerrar sesión?"
        subtitulo="Volverás a la pantalla de inicio de sesión.">
        <View className="flex-row gap-3 px-2 pb-2 pt-3">
          <Boton
            titulo="Cancelar"
            variante="secundario"
            className="flex-1"
            onPress={() => setConfirmarSalida(false)}
          />
          <Boton
            titulo="Cerrar sesión"
            variante="peligro"
            className="flex-1"
            onPress={() => {
              setConfirmarSalida(false);
              onLogout();
            }}
          />
        </View>
      </BottomSheet>
    </View>
  );
}
