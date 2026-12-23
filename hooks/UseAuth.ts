import { useCallback, useEffect, useState } from "react";
import { REQUEST_TIMEOUT_MS, resolveApiBaseUrl } from "../config/api";
// Este es el hook que permite iniciar sesión en la app

// Tipos de datos que se esperan de la API
export interface TokenResponse {
  access_token: string; //Campo obligatorio (Token JWT)
  token_type?: string;
  scope?: string; //Campo opcional (Scope de permisos del token: por ejemplo "técnico")
}

// Tipos de errores que se pueden presentar durante la autenticación y estado http de la respuesta de la API
// Pueden fallar las credenciales, el scope, la validación de datos, la red o el servidor. También puede haber errores desconocidos.
//Validation: Campos vacios
//Credentials: Usuario o contraseña inválidos
//Scope: Scope inválido (no tiene permisos de técnico en terreno)
//Network: Fallo de conexión o timeout
//Server: Error interno del servidor de la API
//Unknown: Cualquier otro error inesperado
export interface AuthError {
  type: "validation" | "credentials" | "scope" | "network" | "server" | "unknown";
  message: string;
  status?: number;
}
// Interfaz para el almacenamiento de tokens, permite guardar, recuperar y eliminar tokens de manera asíncrona
export interface TokenStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

//Nombre de la clave donde se guarda el token en el almacenamiento local
const TOKEN_STORAGE_KEY = "@ula_monitors_field_token";

// Almacenamiento en memoria por defecto, se borra al cerrar/recargar la app.
const memoryStorage: TokenStorage = (() => {
  const store = new Map<string, string>();
  return {
    getItem: async (key) => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
    removeItem: async (key) => {
      store.delete(key);
    },
  };
})();

//son los ajustes opcionales del login (qué URL usar, dónde guardar el token y qué permiso exigir).
interface UseAuthOptions {
  apiBaseUrl?: string;
  storage?: TokenStorage;
  requiredScope?: string;
}

// Traduce o normaliza mensajes de error en inglés del backend al español
function traducirMensajeBackend(
  detail: string | null,
  fallbackEs: string
): string {
  if (!detail) {
    return fallbackEs;
  }

  const limpio = detail.trim();
  const minusculas = limpio.toLowerCase();

  if (
    minusculas.includes("incorrect username or password") ||
    minusculas.includes("invalid credentials") ||
    minusculas.includes("could not validate credentials") ||
    minusculas.includes("invalid username or password")
  ) {
    return "Usuario o contraseña inválidos.";
  }

  if (
    minusculas.includes("not enough permissions") ||
    minusculas.includes("permission denied") ||
    minusculas.includes("forbidden") ||
    minusculas.includes("scope")
  ) {
    return "Tus credenciales no tienen permisos de técnico en terreno (scope inválido).";
  }

  if (
    minusculas.includes("inactive user") ||
    minusculas.includes("user is inactive") ||
    minusculas.includes("disabled")
  ) {
    return "Tu cuenta está desactivada o inactiva.";
  }

  if (
    minusculas.includes("field required") ||
    minusculas.includes("value is not a valid") ||
    minusculas.includes("validation error")
  ) {
    return "Datos de inicio de sesión inválidos.";
  }

  // Si el mensaje parece estar en inglés, usa el mensaje en español por defecto
  const pareceIngles =
    /\b(invalid|incorrect|unauthorized|forbidden|permission|credentials|username|password|token|expired|required|field|error|not found|inactive|disabled)\b/i.test(
      limpio
    );

  return pareceIngles ? fallbackEs : limpio;
}

// Manejo de la autenticación de usuario, incluyendo login, logout y manejo de errores
export function useAuth(options: UseAuthOptions = {}) {
  const storage = options.storage ?? memoryStorage;
  const requiredScope = options.requiredScope ?? "field";
  const baseUrl = resolveApiBaseUrl(options.apiBaseUrl);

  const [token, setToken] = useState<string | null>(null);
  const [scope, setScope] = useState<string | null>(null);
  // Inicia en true mientras se intenta recuperar un token guardado al abrir la app
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  // Indica si hay una petición de login en proceso
  const [isLoading, setIsLoading] = useState<boolean>(false);
  // Almacena el error de autenticación actual, si existe
  const [error, setError] = useState<AuthError | null>(null);

  // Restaura la sesión del usuario al abrir la app, si hay un token guardado en el almacenamiento local
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const savedToken = await storage.getItem(TOKEN_STORAGE_KEY);
        if (mounted && savedToken) {
          setToken(savedToken);
        }
      } catch {
        // Si falla la lectura local, no bloquea el flujo de login
      } finally {
        if (mounted) {
          setIsRestoringSession(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [storage]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<string | null> => {
      // Primero limpia errores previos
      setError(null);

      //Verificación de que existe la URL de la API, si no existe se establece un error desconocido y se retorna null
      if (!baseUrl) {
        setError({
          type: "unknown",
          message:
            "No está configurada la URL base de la API. Revisa tu variable de entorno.",
        });
        return null;
      }

      const cleanUsername = username.trim();
      const cleanPassword = password;

      // Error en caso de que los campos estén vacíos, se establece un error de validación y se retorna null
      if (!cleanUsername && !cleanPassword) {
        setError({
          type: "validation",
          message: "Ingresa tu usuario y contraseña.",
        });
        return null;
      }

      // Error en caso de que el campo de usuario esté vacío, se establece un error de validación y se retorna null
      if (!cleanUsername) {
        setError({
          type: "validation",
          message: "El campo de usuario es obligatorio.",
        });
        return null;
      }

      // Lo mismo pero en la contraseña, se establece un error de validación y se retorna null
      if (!cleanPassword) {
        setError({
          type: "validation",
          message: "El campo de contraseña es obligatorio.",
        });
        return null;
      }

      // Inicia la petición de login, se establece isLoading en true y se crea un AbortController para manejar el timeout
      //(basicamente la pantalla de cargando mientras se espera la respuesta de la API)
      setIsLoading(true);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        // Se prepara el body de la petición con los datos de usuario y contraseña
        // Así se envian los datos como un formulario x-www-form-urlencoded, que es lo que espera la API de ULA Monitors
        const body = new URLSearchParams({
          username: cleanUsername,
          password: cleanPassword,
        }).toString();

        //Se envia la petición POST a la API para obtener el token, con los headers adecuados y el body preparado
        const response = await fetch(`${baseUrl}/token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",// Se espera una respuesta en JSON
          },
          body,
          signal: controller.signal,//Conecta con el AbortController para poder cancelar la petición si se excede el tiempo de espera
        });

        //Prepara un contenedor para el JSON de la respuesta, si es que la respuesta tiene un content-type de application/json
        let data: (TokenResponse & { detail?: unknown }) | null = null;
        // Se obtiene el content-type de la respuesta y si es JSON, se parsea la respuesta a un objeto
        const contentType = response.headers.get("content-type") ?? "";
        if (contentType.includes("application/json")) {
          data = await response.json();
        }

        // Manejo de errores según el código de estado HTTP de la respuesta de la API
        // estableciendo el error correspondiente y retornando null
        if (!response.ok) {
          const backendDetail =
            typeof data?.detail === "string" ? data.detail : null;

          // Error 401 (Unauthorized) indica que las credenciales son inválidas
          if (response.status === 401) {
            setError({
              type: "credentials",
              status: 401,
              message: traducirMensajeBackend(
                backendDetail,
                "Usuario o contraseña inválidos."
              ),
            });
            return null;
          }

          // Error 403 (Forbidden) indica que el usuario no tiene permisos para acceder a la aplicación de técnico en terreno (scope inválido)
          if (response.status === 403) {
            setError({
              type: "scope",
              status: 403,
              message: traducirMensajeBackend(
                backendDetail,
                "Tus credenciales no tienen permisos de técnico en terreno (scope inválido)."
              ),
            });
            return null;
          }

          // Errores 400 (Bad Request) y 422 (Unprocessable Entity) indican que los datos enviados no son válidos
          if (response.status === 400 || response.status === 422) {
            setError({
              type: "validation",
              status: response.status,
              message: traducirMensajeBackend(
                backendDetail,
                "Datos de inicio de sesión inválidos."
              ),
            });
            return null;
          }

          // Errores 500 (Internal Server Error) y superiores indican un fallo en el servidor de la API
          if (response.status >= 500) {
            setError({
              type: "server",
              status: response.status,
              message:
                "El servidor de ULA Monitors presentó un error interno. Intenta más tarde.",
            });
            return null;
          }

          // Cualquier otro error se considera desconocido
          setError({
            type: "unknown",
            status: response.status,
            message: traducirMensajeBackend(
              backendDetail,
              `Error inesperado al autenticar (código ${response.status}).`
            ),
          });
          return null;
        }

        // Si la respuesta es exitosa, se valida que el token esté presente en la respuesta
        if (!data?.access_token) {
          setError({
            type: "unknown",
            message: "La respuesta de autenticación no incluyó un token válido.",
          });
          return null;
        }

        // Si el backend retorna el campo scope, valida que corresponda a técnico en terreno
        if (typeof data.scope === "string" && data.scope.trim().length > 0) {
          const scopes = data.scope.split(/\s+/);
          if (!scopes.includes(requiredScope)) {
            setError({
              type: "scope",
              message: `Se requiere el permiso "${requiredScope}" para usar la aplicación de técnico en terreno.`,
            });
            return null;
          }
          setScope(data.scope);
        }

        //Guarda el token en el almacenamiento local y en el estado del hook, y retorna el token
        //Activa la sesión
        await storage.setItem(TOKEN_STORAGE_KEY, data.access_token);
        setToken(data.access_token);
        return data.access_token;

      } catch (err: unknown) {
        // Manejo de errores de red y timeout
        if (err instanceof Error && err.name === "AbortError") {
          setError({
            type: "network",
            message:
              "Tiempo de espera agotado al conectar con la API. Revisa tu conexión a internet.",
          });
          return null;
        }

        // Cualquier otro error de red se considera un fallo de conexión
        setError({
          type: "network",
          message:
            "No se pudo conectar con la API de ULA Monitors. Verifica tu red e inténtalo de nuevo.",
        });
        return null;
      } finally {
        clearTimeout(timeoutId);
        setIsLoading(false);
      }
    },
    [baseUrl, requiredScope, storage]
  );

  const logout = useCallback(async () => {
    // Limpia el token, scope y error del estado del hook y elimina el token del almacenamiento local
    // Es decir, cierra la sesión del usuario
    setError(null);
    setToken(null);
    setScope(null);
    try {
      await storage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignorar fallo al limpiar storage local
    }
  }, [storage]);

  // Retorna el estado de autenticación y las funciones de login, logout y manejo de errores
  return {
    token,//JWT token activo
    scope,//Permisos recibidos
    isAuthenticated: Boolean(token),
    isRestoringSession,
    isLoading,//Bloquea el boton de login mientras carga
    error,
    login,
    logout,
    clearError,
  };
}