// Linking abre enlaces en otras apps; Platform dice si es iOS o Android
import { Linking, Platform } from 'react-native';

// Abre la app de mapas del teléfono en una ubicación (para llegar a un centro de cultivo)
// iOS abre Apple Maps y Android la app de mapas que tenga el técnico (geo:).
// Si no se puede abrir, se usa Google Maps en el navegador.
export async function abrirEnMapas(
  latitud: number,
  longitud: number,
  nombre: string
): Promise<void> {
  // "-41.8,-73.1": así esperan las coordenadas las apps de mapas
  const coordenadas = `${latitud},${longitud}`;
  // El nombre se codifica para que espacios y tildes no rompan el enlace
  const etiqueta = encodeURIComponent(nombre);
  // Platform.select elige el valor según el sistema (en web devuelve undefined)
  const nativa = Platform.select({
    ios: `https://maps.apple.com/?ll=${coordenadas}&q=${etiqueta}`,
    android: `geo:${coordenadas}?q=${coordenadas}(${etiqueta})`,
  });
  // Respaldo que funciona en cualquier navegador
  const web = `https://www.google.com/maps/search/?api=1&query=${coordenadas}`;

  try {
    await Linking.openURL(nativa ?? web);
  } catch {
    // Si el teléfono no tiene una app que abra el enlace nativo, se abre Google Maps
    await Linking.openURL(web);
  }
}
