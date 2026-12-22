import React from 'react';
import { Text, View } from 'react-native';
// Márgenes seguros del teléfono: insets.top es el alto de la barra de estado / notch
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colores } from '../utils/colores';

// Encabezado de las pantallas principales: franja verde (el mismo de Intervenciones) con círculos decorativos
// "derecha" recibe botones y "children" lo que va debajo del título
interface EncabezadoProps {
  titulo: string;
  // Texto pequeño bajo el título (opcional)
  subtitulo?: string | null;
  // Elementos a la derecha del título, por ejemplo un botón
  derecha?: React.ReactNode;
  // Contenido bajo el título; en el perfil es el avatar con el nombre de usuario
  children?: React.ReactNode;
}

export function Encabezado({
  titulo,
  subtitulo = null,
  derecha = null,
  children = null,
}: EncabezadoProps) {
  // Hook que entrega los márgenes seguros de la pantalla
  const insets = useSafeAreaInsets();

  return (
    // El relleno superior suma el alto de la barra de estado, para que el título no quede debajo de ella
    <View
      className="rounded-b-3xl px-5 pb-5"
      style={{ paddingTop: insets.top + 14, backgroundColor: colores.encabezado }}>
      {/* Círculos decorativos (en una capa recortada aparte) */}
      {/* pointerEvents="none" hace que los toques los atraviesen */}
      <View className="absolute inset-0 overflow-hidden rounded-b-3xl" pointerEvents="none">
        <View className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand/20" />
        <View className="absolute -left-12 top-24 h-32 w-32 rounded-full bg-brand-light/10" />
      </View>

      {/* Fila del título: el texto ocupa el espacio libre y "derecha" queda al final */}
      <View className="flex-row items-center">
        <View className="flex-1 pr-3">
          {/* accessibilityRole="header" indica al lector de pantalla que es el título */}
          <Text className="text-3xl font-extrabold text-white" accessibilityRole="header">
            {titulo}
          </Text>
          {subtitulo ? <Text className="mt-1 text-sm text-brand-light">{subtitulo}</Text> : null}
        </View>
        {derecha}
      </View>

      {/* Lo que se pase como children va debajo, separado del título */}
      {children ? <View className="mt-4">{children}</View> : null}
    </View>
  );
}
