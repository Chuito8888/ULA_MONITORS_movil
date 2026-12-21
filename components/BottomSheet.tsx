import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NATIVO } from '../utils/colores';

// Hoja inferior (bottom sheet) para confirmaciones y opciones rápidas
// Sube desde abajo sobre un fondo oscuro. Se cierra tocando el fondo, arrastrando la manija hacia abajo
// o con el botón "atrás" de Android
interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  titulo?: string | null;
  subtitulo?: string | null;
  children: React.ReactNode;
}

export function BottomSheet({
  visible,
  onClose,
  titulo = null,
  subtitulo = null,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  // Alto actual de la pantalla: cambia al girar el teléfono o redimensionar la ventana
  const { height: altoPantalla } = useWindowDimensions();
  // Se mantiene montada mientras termina la animación de salida
  const [montada, setMontada] = useState(visible);
  const [progreso] = useState(() => new Animated.Value(0)); // 0 = escondida, 1 = arriba
  const [arrastre] = useState(() => new Animated.Value(0)); // cuánto la bajó el dedo

  // Al pedir que se muestre, se monta en el mismo render (sin esperar a un efecto)
  if (visible && !montada) {
    setMontada(true);
  }

  const traslado = useMemo(
    () =>
      Animated.add(
        progreso.interpolate({ inputRange: [0, 1], outputRange: [altoPantalla, 0] }),
        arrastre
      ),
    [progreso, arrastre, altoPantalla]
  );

  useEffect(() => {
    if (visible) {
      arrastre.setValue(0);
      Animated.timing(progreso, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVO,
      }).start();
      return;
    }
    Animated.timing(progreso, {
      toValue: 0,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: NATIVO,
    }).start();
    // Se desmonta con un temporizador (y no al terminar la animación) para que una animación
    // interrumpida nunca deje una hoja invisible tapando la pantalla
    const salida = setTimeout(() => setMontada(false), 220);
    return () => clearTimeout(salida);
  }, [visible, progreso, arrastre]);

  // Arrastre de la manija: si baja lo suficiente (o rápido), se cierra; si no, vuelve a su lugar
  const gestos = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
        onPanResponderMove: (_, g) => arrastre.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > 100 || g.vy > 1.1) {
            onClose();
          } else {
            Animated.spring(arrastre, {
              toValue: 0,
              bounciness: 4,
              useNativeDriver: NATIVO,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(arrastre, { toValue: 0, useNativeDriver: NATIVO }).start();
        },
      }),
    [arrastre, onClose]
  );

  if (!montada) return null;

  return (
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
            opacity: progreso,
          }}>
          <Pressable
            style={{ flex: 1 }}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
          />
        </Animated.View>

        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'flex-end' }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Animated.View
            style={{
              maxHeight: altoPantalla * 0.88,
              flexShrink: 1,
              transform: [{ translateY: traslado }],
            }}>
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
                {subtitulo ? (
                  <Text className="mt-0.5 text-sm text-gray-500">{subtitulo}</Text>
                ) : null}
              </View>

              <ScrollView
                style={{ flexShrink: 1 }}
                contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }}
                bounces={false}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets>
                {children}
              </ScrollView>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
