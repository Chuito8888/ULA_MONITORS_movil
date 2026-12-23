// useState guarda la animación y si la hoja está montada, useEffect lanza las animaciones
// y useMemo evita recrear cálculos y gestos en cada render
import React, { useEffect, useMemo, useState } from 'react';
import {
  // Animated: valores y vistas que se pueden animar
  Animated,
  // Easing: curvas de aceleración de las animaciones
  Easing,
  // Modal: dibuja la hoja por encima de toda la app
  Modal,
  // PanResponder: detecta el arrastre del dedo sobre la manija
  PanResponder,
  Pressable,
  Platform,
  ScrollView,
  Text,
  // useWindowDimensions: hook que entrega el tamaño actual de la pantalla
  useWindowDimensions,
  View,
} from 'react-native';
// Márgenes seguros del teléfono (barra de gestos, notch), para que el contenido no quede tapado
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// true en el teléfono y false en web (decide si la animación corre en el hilo nativo)
import { NATIVO } from '../utils/colores';

// Hoja inferior (bottom sheet) para confirmaciones y opciones rápidas
// Sube desde abajo sobre un fondo oscuro. Se cierra tocando el fondo, arrastrando la manija hacia abajo
// o con el botón "atrás" de Android
interface BottomSheetProps {
  // Si la hoja se muestra o no (lo controla la pantalla que la usa)
  visible: boolean;
  // Se llama cuando el usuario pide cerrarla (fondo, arrastre o botón atrás)
  onClose: () => void;
  titulo?: string | null;
  subtitulo?: string | null;
  // Contenido de la hoja
  children: React.ReactNode;
}

export function BottomSheet({
  visible,
  onClose,
  titulo = null,
  subtitulo = null,
  children,
}: BottomSheetProps) {
  // Espacio que ocupa la barra inferior del sistema
  const insets = useSafeAreaInsets();
  // Alto actual de la pantalla: cambia al girar el teléfono o redimensionar la ventana
  const { height: altoPantalla } = useWindowDimensions();
  // Se mantiene montada mientras termina la animación de salida
  const [montada, setMontada] = useState(visible);
  // Los Animated.Value se crean una sola vez (la función de useState solo corre en el primer render)
  const [progreso] = useState(() => new Animated.Value(0)); // 0 = escondida, 1 = arriba
  const [arrastre] = useState(() => new Animated.Value(0)); // cuánto la bajó el dedo

  // Al pedir que se muestre, se monta en el mismo render (sin esperar a un efecto)
  if (visible && !montada) {
    setMontada(true);
  }

  // Posición vertical de la hoja = desplazamiento de la animación + lo que la bajó el dedo
  // Con progreso 0 queda un alto de pantalla más abajo (fuera de la vista) y con 1 en su lugar
  const traslado = useMemo(
    () =>
      Animated.add(
        progreso.interpolate({ inputRange: [0, 1], outputRange: [altoPantalla, 0] }),
        arrastre
      ),
    [progreso, arrastre, altoPantalla]
  );

  // Anima la entrada o la salida cada vez que cambia "visible"
  useEffect(() => {
    if (visible) {
      // Entrada: se borra cualquier arrastre anterior y sube en 280 ms frenando al final
      arrastre.setValue(0);
      Animated.timing(progreso, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVO,
      }).start();
      return;
    }
    // Salida: baja en 200 ms acelerando
    Animated.timing(progreso, {
      toValue: 0,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: NATIVO,
    }).start();
    // Se desmonta con un temporizador (y no al terminar la animación) para que una animación
    // interrumpida nunca deje una hoja invisible tapando la pantalla
    const salida = setTimeout(() => setMontada(false), 220);
    // Limpieza: si vuelve a abrirse antes de los 220 ms, se cancela el desmontaje
    return () => clearTimeout(salida);
  }, [visible, progreso, arrastre]);

  // Arrastre de la manija: si baja lo suficiente (o rápido), se cierra; si no, vuelve a su lugar
  const gestos = useMemo(
    () =>
      PanResponder.create({
        // Se toma el control del gesto apenas se toca la manija
        onStartShouldSetPanResponder: () => true,
        // ...o cuando el dedo ya se movió más de 4 px en vertical
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
        // Sigue al dedo, pero solo hacia abajo (nunca sube más allá de su lugar)
        onPanResponderMove: (_, g) => arrastre.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          // Más de 100 px hacia abajo, o un movimiento rápido, cierra la hoja
          if (g.dy > 100 || g.vy > 1.1) {
            onClose();
          } else {
            // Si no, vuelve a su lugar con un pequeño rebote
            Animated.spring(arrastre, {
              toValue: 0,
              bounciness: 4,
              useNativeDriver: NATIVO,
            }).start();
          }
        },
        // Si otro componente le quita el gesto, la hoja vuelve a su lugar
        onPanResponderTerminate: () => {
          Animated.spring(arrastre, { toValue: 0, useNativeDriver: NATIVO }).start();
        },
      }),
    [arrastre, onClose]
  );

  // Cerrada y sin animación pendiente: no se dibuja nada
  if (!montada) return null;

  return (
    // animationType="none" porque la animación la hace este componente;
    // onRequestClose es el botón "atrás" de Android
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onClose}>
      {/* Mientras se esconde ya no recibe toques */}
      <View
        style={{ flex: 1, justifyContent: 'flex-end' }}
        pointerEvents={visible ? 'auto' : 'none'}>
        {/* Fondo oscuro: tocarlo cierra la hoja */}
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(11, 36, 29, 0.55)',
            // Se oscurece a la par que sube la hoja
            opacity: progreso,
          }}>
          <Pressable
            style={{ flex: 1 }}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
          />
        </Animated.View>

        {/* La hoja ocupa como máximo el 88% del alto y se mueve según "traslado" */}
        <Animated.View
          style={{ maxHeight: altoPantalla * 0.88, transform: [{ translateY: traslado }] }}>
          <View
            className="rounded-t-3xl bg-white"
            style={{ flexShrink: 1, paddingBottom: insets.bottom + 12 }}>
            {/* Manija + título: desde aquí se arrastra para cerrar */}
            <View {...gestos.panHandlers} className="px-5 pb-2 pt-3">
              <View className="mb-3 h-1.5 w-12 self-center rounded-full bg-brand-gray" />
              {titulo ? (
                <Text className="text-lg font-bold text-brand-dark" accessibilityRole="header">
                  {titulo}
                </Text>
              ) : null}
              {subtitulo ? <Text className="mt-0.5 text-sm text-gray-500">{subtitulo}</Text> : null}
            </View>

            {/* Si el contenido es largo, se desplaza dentro de la hoja */}
            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }}
              bounces={false}
              keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
