// Íconos de Ionicons (los mismos que usa la barra de pestañas)
import Ionicons from '@expo/vector-icons/Ionicons';
// Tipo del objeto "navigation" de las pestañas, para que TypeScript conozca sus rutas
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
// useFocusEffect: como useEffect, pero se ejecuta cada vez que la pestaña queda visible
// useNavigation: entrega el objeto para cambiar de pestaña desde cualquier componente
import { useFocusEffect, useNavigation } from '@react-navigation/native';
// Hooks de React usados en esta pantalla (ver la explicación de cada uno donde se usa)
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
// Hoja inferior para el detalle de una intervención y la confirmación de salida
import { BottomSheet } from '../components/BottomSheet';
import { Boton } from '../components/Boton';
// Franja verde superior con el título de la pantalla
import { Encabezado } from '../components/Encabezado';
// useJornada entrega los datos de "Mi jornada" que se cargan desde la API
import { type IntervencionCerrada, useJornada } from '../context/JornadaContext';
import type { TechnicianTabParamList } from '../types/navigation';
import { colores, sombraTarjeta } from '../utils/colores';
// Funciones para mostrar fechas, números y resultados de forma legible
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
  // Cierra la sesión y vuelve al login (viene desde App.tsx a través del navegador de pestañas)
  onLogout: () => Promise<void> | void;
}

// ---------------------------------------------------------------------------
// Componentes pequeños que solo usa esta pantalla
// ---------------------------------------------------------------------------

interface EstadisticaProps {
  // Número que se muestra grande (null = todavía no se sabe)
  valor: number | null;
  // Texto bajo el número ("Cerradas", "Pendientes"...)
  etiqueta: string;
  icono: NombreIcono;
  // Si es true y aún no hay valor, se muestra una ruedita de carga
  cargando: boolean;
  // Si se pasa, la tarjeta se puede tocar
  onPress?: () => void;
  // Texto que lee el lector de pantalla cuando la tarjeta se puede tocar
  etiquetaAccion?: string;
}

// Tarjeta con un número de la jornada (cerradas, sensores nuevos o pendientes)
function Estadistica({
  valor,
  etiqueta,
  icono,
  cargando,
  onPress,
  etiquetaAccion,
}: EstadisticaProps) {
  return (
    // Pressable funciona como botón solo si hay onPress; si no, queda desactivado
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? etiquetaAccion : undefined}
      className={`flex-1 rounded-2xl bg-white p-3 ${onPress ? 'active:bg-brand-gray/40' : ''}`}
      style={sombraTarjeta}>
      <View className="flex-row items-center justify-between">
        <Ionicons name={icono} size={20} color={colores.brand} />
        {/* La flecha indica que la tarjeta lleva a otra pantalla */}
        {onPress ? <Ionicons name="chevron-forward" size={16} color={colores.brandLight} /> : null}
      </View>
      {/* Mientras carga se muestra la ruedita; después el número (o "—" si no hay dato) */}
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
  // La última fila no lleva línea divisoria abajo
  ultima: boolean;
  // Si se pasa, la fila se puede tocar (abre el detalle)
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
      {/* Círculo con el ícono a la izquierda */}
      <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-brand-light/30">
        <Ionicons name={icono} size={18} color={colores.brandDark} />
      </View>
      {/* Título y detalle ocupan el resto del ancho (flex-1) */}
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
  // Por cada resultado posible (back_online, replaced...) se cuenta cuántas cerradas lo tienen
  const conteo = VALORES_RESULTADO.map((valor) => ({
    valor,
    cantidad: cerradas.filter((i) => i.outcome === valor).length,
  }));

  return (
    <View className="rounded-2xl bg-white px-4 py-2" style={sombraTarjeta}>
      {conteo.map(({ valor, cantidad }) => {
        // Porcentaje del total, para el largo de la barra (se evita dividir por 0)
        const porcentaje = cerradas.length > 0 ? (cantidad / cerradas.length) * 100 : 0;
        return (
          <View key={valor} className="py-2">
            {/* Ícono, nombre del resultado y cantidad */}
            <View className="flex-row items-center">
              <Ionicons name={iconoResultado(valor)} size={16} color={colores.brandDark} />
              <Text className="ml-2 flex-1 text-sm font-medium text-brand-dark">
                {nombreResultado(valor)}
              </Text>
              <Text className="text-sm font-bold text-brand-dark">{cantidad}</Text>
            </View>
            {/* Barra de progreso: el fondo claro es el 100% y la parte oscura el porcentaje */}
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

// ---------------------------------------------------------------------------
// Pantalla principal
// ---------------------------------------------------------------------------

export function ProfileScreen({ onLogout }: ProfileScreenProps) {
  // Hook propio: lee del JornadaProvider los datos de la jornada ya cargados desde la API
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
  // Para ir a la pestaña de Intervenciones al tocar "Pendientes"
  const navigation = useNavigation<BottomTabNavigationProp<TechnicianTabParamList>>();
  // useState: controla si se ve la hoja "¿Cerrar sesión?"
  const [confirmarSalida, setConfirmarSalida] = useState<boolean>(false);
  // true mientras corre el pull to refresh (muestra la ruedita arriba de la lista)
  const [refrescando, setRefrescando] = useState<boolean>(false);
  // Intervención cuyo detalle se muestra (se conserva al cerrar, para que no se vacíe durante la animación)
  const [detalle, setDetalle] = useState<IntervencionCerrada | null>(null);
  // Si la hoja de detalle está abierta (separado de "detalle" por la razón de arriba)
  const [detalleVisible, setDetalleVisible] = useState<boolean>(false);
  // Hora actual en ms; se actualiza cada 30 s. Se pasa una función para calcularla solo en el primer render
  const [ahora, setAhora] = useState<number>(() => Date.now());

  // Al entrar al perfil se recarga, y mientras siga abierto se refresca solo
  // useFocusEffect corre cuando la pestaña se enfoca y su limpieza (clearInterval) al salir de ella,
  // así no se consulta la API cuando el técnico está en otra pestaña.
  // Necesita useCallback para no reiniciarse en cada render
  useFocusEffect(
    useCallback(() => {
      recargar();
      const intervalo = setInterval(recargar, REFRESCO_MS);
      return () => clearInterval(intervalo);
    }, [recargar])
  );

  // Reloj para que "Actualizado hace X min" no quede congelado
  // useEffect con [] corre una sola vez al montar la pantalla; la limpieza detiene el reloj al desmontar
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), RELOJ_MS);
    return () => clearInterval(reloj);
  }, []);

  // Pull to refresh: muestra la ruedita, espera la recarga y la esconde
  const alDeslizar = useCallback(async () => {
    setRefrescando(true);
    await recargar();
    setRefrescando(false);
  }, [recargar]);

  // Si "ahora" quedó atrás de la última consulta, se usa la hora de la consulta
  // useMemo: el texto solo se vuelve a armar cuando cambia la hora de actualización o el reloj
  const textoActualizado = useMemo(
    () =>
      actualizado
        ? `Actualizado ${haceCuanto(actualizado, Math.max(ahora, actualizado.getTime()))}`
        : null,
    [actualizado, ahora]
  );

  // Nombre del sensor de la intervención abierta en el detalle (null si no tiene sensor)
  const sensorDetalle = detalle ? nombreSensor(detalle.sensor_id) : null;

  return (
    <View className="flex-1" style={{ backgroundColor: colores.fondo }}>
      {/* Encabezado: avatar con iniciales, nombre de usuario y hora de vencimiento de la sesión */}
      <Encabezado titulo="Mi perfil">
        <View className="flex-row items-center">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-gray">
            <Text className="text-2xl font-extrabold text-brand-dark">{iniciales(usuario)}</Text>
          </View>
          <View className="ml-4 flex-1">
            {/* numberOfLines={1} corta con "..." los nombres demasiado largos */}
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

      {/* Contenido desplazable; RefreshControl agrega el "deslizar hacia abajo para actualizar" */}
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
        {/* Aviso de error: tocarlo vuelve a intentar la carga */}
        {error ? (
          <Pressable
            onPress={recargar}
            accessibilityRole="button"
            className="mb-4 flex-row items-center rounded-xl border border-red-300 bg-red-50 p-3">
            <Ionicons name="alert-circle" size={20} color={colores.peligro} />
            <Text className="ml-2 flex-1 text-sm text-red-700">{error} Toca para reintentar.</Text>
          </Pressable>
        ) : null}

        {/* Título de la sección y hace cuánto se actualizó */}
        <View className="mb-2 flex-row items-baseline justify-between">
          <Text className="text-base font-bold text-brand-dark">Mi jornada</Text>
          {textoActualizado ? (
            <Text className="text-xs text-gray-600">{textoActualizado}</Text>
          ) : null}
        </View>
        {/* Las tres tarjetas de números, una al lado de la otra */}
        <View className="flex-row gap-2">
          <Estadistica
            valor={cargando ? null : cerradas.length}
            etiqueta="Cerradas"
            icono="checkmark-done-outline"
            cargando={cargando}
          />
          {/* Los sensores se cuentan desde los eventos de la app, así que nunca esperan a la API */}
          <Estadistica
            valor={sensoresRegistrados.length}
            etiqueta="Sensores nuevos"
            icono="hardware-chip-outline"
            cargando={false}
          />
          {/* Única tarjeta que se puede tocar: lleva a la pestaña de Intervenciones */}
          <Estadistica
            valor={pendientes}
            etiqueta="Pendientes"
            icono="clipboard-outline"
            cargando={cargando}
            onPress={() => navigation.navigate('Interventions')}
            etiquetaAccion="Ver intervenciones pendientes"
          />
        </View>

        {/* El resumen por resultado solo aparece si ya cerró alguna intervención */}
        {!cargando && cerradas.length > 0 ? (
          <>
            <Text className="mb-2 mt-6 text-base font-bold text-brand-dark">
              Resultados de tu jornada
            </Text>
            <ResumenResultados cerradas={cerradas} />
          </>
        ) : null}

        {/* Lista de intervenciones cerradas en la jornada */}
        <Text className="mb-2 mt-6 text-base font-bold text-brand-dark">
          Cerradas en tu jornada
        </Text>
        <View className="overflow-hidden rounded-2xl bg-white" style={sombraTarjeta}>
          {/* Tres casos: cargando, lista vacía o la lista con una fila por intervención */}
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
                // Al tocarla se guarda cuál es y se abre la hoja de detalle
                onPress={() => {
                  setDetalle(i);
                  setDetalleVisible(true);
                }}
              />
            ))
          )}
        </View>

        {/* Sensores registrados desde la app en la jornada (solo si hay alguno) */}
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

        {/* No cierra la sesión directo: primero pide confirmación en una hoja inferior */}
        <Boton
          titulo="Cerrar sesión"
          icono="log-out-outline"
          variante="peligroSuave"
          className="mt-8"
          onPress={() => setConfirmarSalida(true)}
        />

        {/* Pie de página; {'\n'} es un salto de línea dentro del texto */}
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
            {/* Pastilla con el resultado del cierre */}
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
            {/* Cada dato tiene un texto de reemplazo por si la API no lo trae */}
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

      {/* Confirmación para cerrar sesión */}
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
          {/* Primero se cierra la hoja y luego se avisa a App.tsx para volver al login */}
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
