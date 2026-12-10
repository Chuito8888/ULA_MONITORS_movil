// Contenido del JWT que entrega POST /token
// sub = nombre de usuario con el que se inició sesión, exp = vencimiento en segundos
export interface ContenidoToken {
  sub?: string;
  exp?: number;
  scopes?: string[];
}

// Lee el contenido del JWT sin validarlo: la firma la valida el servidor en cada petición
export function leerToken(token: string | null): ContenidoToken | null {
  if (!token) return null;
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const conRelleno = parte + '='.repeat((4 - (parte.length % 4)) % 4);
    return JSON.parse(atob(conRelleno)) as ContenidoToken;
  } catch {
    return null;
  }
}
