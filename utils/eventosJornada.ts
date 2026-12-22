// Avisos de lo que hace el técnico en la app, para que "Mi jornada" del perfil se actualice al instante
// Los hooks que escriben en la API (cerrar intervención, registrar sensor) emiten el evento
// y el JornadaProvider lo escucha. Así ninguna pantalla tiene que avisarle al perfil a mano.
//
// Es el patrón "publicar / suscribirse":
// - emitirJornada('intervencionCerrada', { id })  -> lo llama hooks/useInterventions.ts
// - emitirJornada('sensorRegistrado', sensor)      -> lo llama hooks/useSensors.ts
// - suscribirJornada(...)                          -> lo usan context/JornadaContext.tsx y hooks/useCentros.ts

// Nombre de cada evento y el tipo del dato que lleva
interface EventosJornada {
  // Id de la intervención que se acaba de cerrar
  intervencionCerrada: { id: string | number };
  // El sensor tal como lo devolvió POST /sensors
  sensorRegistrado: unknown;
}

// 'intervencionCerrada' | 'sensorRegistrado'
type NombreEvento = keyof EventosJornada;
// Función que recibe el dato del evento K (TypeScript revisa que el dato corresponda al evento)
type Oyente<K extends NombreEvento> = (dato: EventosJornada[K]) => void;

// Por cada evento, el conjunto de funciones que lo están escuchando
// Se usa Set para que la misma función no quede agregada dos veces
// Vive fuera de los componentes, así que es compartido por toda la app
const oyentes: { [K in NombreEvento]: Set<Oyente<K>> } = {
  intervencionCerrada: new Set(),
  sensorRegistrado: new Set(),
};

// Avisa a todos los oyentes de un evento, pasándoles el dato
export function emitirJornada<K extends NombreEvento>(evento: K, dato: EventosJornada[K]): void {
  (oyentes[evento] as Set<Oyente<K>>).forEach((oyente) => oyente(dato));
}

// Empieza a escuchar un evento
// Devuelve la función para dejar de escuchar
// (se llama en la limpieza del useEffect para no dejar oyentes de pantallas que ya no existen)
export function suscribirJornada<K extends NombreEvento>(evento: K, oyente: Oyente<K>): () => void {
  const lista = oyentes[evento] as Set<Oyente<K>>;
  lista.add(oyente);
  return () => {
    lista.delete(oyente);
  };
}
