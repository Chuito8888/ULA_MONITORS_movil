import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { colores } from '../utils/colores';
import type { NombreIcono } from '../utils/formato';

// Botón con las variantes de la app: primario, secundario, peligro y peligro suave
const VARIANTES = {
  primario: { caja: 'bg-brand active:bg-brand-dark', texto: 'text-white', color: colores.blanco },
  secundario: {
    caja: 'border border-brand-light bg-white active:bg-brand-gray/40',
    texto: 'text-brand-dark',
    color: colores.brandDark,
  },
  peligro: { caja: 'bg-red-600 active:bg-red-700', texto: 'text-white', color: colores.blanco },
  peligroSuave: {
    caja: 'border border-red-300 bg-red-50 active:bg-red-100',
    texto: 'text-red-700',
    color: colores.peligro,
  },
};

interface BotonProps {
  titulo: string;
  onPress: () => void;
  variante?: keyof typeof VARIANTES;
  icono?: NombreIcono | null;
  cargando?: boolean;
  deshabilitado?: boolean;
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
  const estilo = VARIANTES[variante];
  const inactivo = deshabilitado || cargando;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      className={`h-12 flex-row items-center justify-center rounded-xl px-5 ${estilo.caja} ${deshabilitado ? 'opacity-50' : ''} ${className}`}>
      {cargando ? (
        <ActivityIndicator size="small" color={estilo.color} />
      ) : icono ? (
        <Ionicons name={icono} size={20} color={estilo.color} />
      ) : null}
      <Text className={`text-base font-bold ${estilo.texto} ${cargando || icono ? 'ml-2' : ''}`}>
        {titulo}
      </Text>
    </Pressable>
  );
}
