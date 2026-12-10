// Avisos de lo que hace el técnico en la app, para que "Mi jornada" del perfil se actualice al instante
// Los hooks que escriben en la API (cerrar intervención, registrar sensor) emiten el evento
// y el JornadaProvider lo escucha. Así ninguna pantalla tiene que avisarle al perfil a mano.

interface EventosJornada {
  intervencionCerrada: { id: string | number };
  // El sensor tal como lo devolvió POST /sensors
  sensorRegistrado: unknown;
}

type NombreEvento = keyof EventosJornada;
type Oyente<K extends NombreEvento> = (dato: EventosJornada[K]) => void;

const oyentes: { [K in NombreEvento]: Set<Oyente<K>> } = {
  intervencionCerrada: new Set(),
  sensorRegistrado: new Set(),
};

export function emitirJornada<K extends NombreEvento>(evento: K, dato: EventosJornada[K]): void {
  (oyentes[evento] as Set<Oyente<K>>).forEach((oyente) => oyente(dato));
}

// Devuelve la función para dejar de escuchar
export function suscribirJornada<K extends NombreEvento>(evento: K, oyente: Oyente<K>): () => void {
  const lista = oyentes[evento] as Set<Oyente<K>>;
  lista.add(oyente);
  return () => {
    lista.delete(oyente);
  };
}
