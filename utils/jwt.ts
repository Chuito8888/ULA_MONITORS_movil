// Contenido del JWT que entrega POST /token
// sub = nombre de usuario con el que se inició sesión, exp = vencimiento en segundos
// Un JWT tiene tres partes separadas por puntos: encabezado.contenido.firma
export interface ContenidoToken {
  sub?: string;
  exp?: number;
  // Permisos del usuario; el técnico necesita "field"
  scopes?: string[];
}

// Lee el contenido del JWT sin validarlo: la firma la valida el servidor en cada petición
// Devuelve null si no hay token o si no se puede leer
export function leerToken(token: string | null): ContenidoToken | null {
  if (!token) return null;
  try {
    // Se toma la parte del medio (el contenido). Viene en "base64url", que usa - y _ en vez de + y /,
    // así que se reemplazan para poder decodificarla como base64 normal
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    // base64 necesita un largo múltiplo de 4: se completa con "=" lo que falte
    const conRelleno = parte + '='.repeat((4 - (parte.length % 4)) % 4);
    // atob decodifica el base64 a texto, y ese texto es un JSON
    return JSON.parse(atob(conRelleno)) as ContenidoToken;
  } catch {
    // Token mal formado: se trata como si no hubiera datos
    return null;
  }
}
