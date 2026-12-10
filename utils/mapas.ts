import { Linking, Platform } from 'react-native';

// Abre la app de mapas del teléfono en una ubicación (para llegar a un centro de cultivo)
// iOS abre Apple Maps y Android la app de mapas que tenga el técnico (geo:).
// Si no se puede abrir, se usa Google Maps en el navegador.
export async function abrirEnMapas(
  latitud: number,
  longitud: number,
  nombre: string
): Promise<void> {
  const coordenadas = `${latitud},${longitud}`;
  const etiqueta = encodeURIComponent(nombre);
  const nativa = Platform.select({
    ios: `https://maps.apple.com/?ll=${coordenadas}&q=${etiqueta}`,
    android: `geo:${coordenadas}?q=${coordenadas}(${etiqueta})`,
  });
  const web = `https://www.google.com/maps/search/?api=1&query=${coordenadas}`;

  try {
    await Linking.openURL(nativa ?? web);
  } catch {
    await Linking.openURL(web);
  }
}
