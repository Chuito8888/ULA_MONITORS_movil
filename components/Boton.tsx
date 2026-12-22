import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { colores } from '../utils/colores';
import type { NombreIcono } from '../utils/formato';

// Botón con las variantes de la app: primario, secundario, peligro y peligro suave
// Cada variante define:
// - caja: clases de Tailwind del fondo y borde ("active:" es el color mientras se mantiene presionado)
// - texto: clases del texto
// - color: color en JS para el ícono y la ruedita (a ellos no les llega className)
const VARIANTES = {
  // Acción principal: fondo verde oscuro
  primario: { caja: 'bg-brand active:bg-brand-dark', texto: 'text-white', color: colores.blanco },
  // Acción secundaria (Cancelar, Listo): fondo blanco con borde
  secundario: {
    caja: 'border border-brand-light bg-white active:bg-brand-gray/40',
    texto: 'text-brand-dark',
    color: colores.brandDark,
  },
  // Confirmar algo destructivo: fondo rojo
  peligro: { caja: 'bg-red-600 active:bg-red-700', texto: 'text-white', color: colores.blanco },
  // Acción destructiva que todavía pide confirmación (ej. "Cerrar sesión" del perfil): rojo claro
  peligroSuave: {
    caja: 'border border-red-300 bg-red-50 active:bg-red-100',
    texto: 'text-red-700',
    color: colores.peligro,
  },
};

interface BotonProps {
  titulo: string;
  onPress: () => void;
  // Solo acepta los nombres de VARIANTES ("primario", "secundario", "peligro", "peligroSuave")
  variante?: keyof typeof VARIANTES;
  // Ícono de Ionicons a la izquierda del texto
  icono?: NombreIcono | null;
  // Muestra una ruedita en lugar del ícono y bloquea el botón
  cargando?: boolean;
  // Bloquea el botón y lo muestra semitransparente
  deshabilitado?: boolean;
  // Clases extra de Tailwind (márgenes, flex-1, etc.)
  className?: string;
}

export function Boton({
  titulo,
  onPress,
  variante = 'primario',
  icono = null,
  cargando = false,
  deshabilitado = false,
  className = '',
}: BotonProps) {
  // Clases y color de la variante elegida
  const estilo = VARIANTES[variante];
  // Mientras carga tampoco se puede tocar, para no enviar dos veces lo mismo
  const inactivo = deshabilitado || cargando;

  return (
    // accessibilityState avisa al lector de pantalla si está desactivado u ocupado
    <Pressable
      onPress={onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      className={`h-12 flex-row items-center justify-center rounded-xl px-5 ${estilo.caja} ${deshabilitado ? 'opacity-50' : ''} ${className}`}>
      {/* Primero la ruedita si está cargando; si no, el ícono (si tiene) */}
      {cargando ? (
        <ActivityIndicator size="small" color={estilo.color} />
      ) : icono ? (
        <Ionicons name={icono} size={20} color={estilo.color} />
      ) : null}
      {/* Se deja espacio a la izquierda del texto solo si hay ícono o ruedita */}
      <Text className={`text-base font-bold ${estilo.texto} ${cargando || icono ? 'ml-2' : ''}`}>
        {titulo}
      </Text>
    </Pressable>
  );
}
