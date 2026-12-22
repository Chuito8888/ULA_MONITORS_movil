// Platform dice en qué sistema corre la app: 'ios', 'android' o 'web'
import { Platform } from 'react-native';

// La misma paleta de tailwind.config.js, pero en JS
// Se usa donde no llega className: íconos, ActivityIndicator, RefreshControl y sombras
// Si se cambia un color aquí, hay que cambiarlo también en tailwind.config.js
export const colores = {
  // Verde principal (botones primarios, íconos, barras)
  brand: '#133b2f',
  // Verde casi negro para textos
  brandDark: '#0b241d',
  // Verde claro para detalles y flechas
  brandLight: '#8ab4a6',
  // Gris claro para bordes y separadores
  brandGray: '#c8d1d9',
  // Verde de los encabezados y fondo claro de las pestañas (igual que Intervenciones)
  encabezado: '#094a48',
  fondo: '#eef6f0',
  // Verdes de la pestaña Intervenciones: texto oscuro, acento de tarjetas, íconos y fondos suaves
  verdeOscuro: '#052e16',
  acento: '#10685b',
  verde: '#15803d',
  verdeSuave: '#dcfce7',
  // Estados de sensores (los mismos del Dashboard web): ámbar = fuera de rango, coral = sin transmitir
  ambar: '#e9b949',
  coral: '#e57373',
  blanco: '#ffffff',
  // Rojo para errores y acciones peligrosas (cerrar sesión)
  peligro: '#b91c1c',
};

// En web no existe el "native driver" de las animaciones; en el teléfono sí
// (con el native driver la animación corre en el hilo nativo y no se traba si JS está ocupado)
export const NATIVO = Platform.OS !== 'web';

// Sombra de las tarjetas de Intervenciones, para que todas las pestañas se vean iguales
// shadow* = sombra en iOS, elevation = sombra en Android
export const sombraSuave = {
  shadowColor: colores.verdeOscuro,
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
};

// Sombra suave para tarjetas (iOS usa shadow*, Android usa elevation)
// Un poco más marcada que sombraSuave; la usan las tarjetas del perfil
export const sombraTarjeta = {
  shadowColor: colores.brandDark,
  shadowOpacity: 0.12,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 3 },
  elevation: 3,
};
