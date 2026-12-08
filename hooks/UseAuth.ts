import { useCallback, useEffect, useState } from "react";
//Este es el hhook que permite iniciar sesión en la app

const API_BASE_URL = "https://ulamonitors-uat-back.grye.org";
const REQUEST_TIMEOUT_MS = 10000;

export interface TokenResponse {
    access_token: string;
    token_type?: string;
    scope?: string;
}

export interface AuthError {
    type: "validation" | "credentials" | "scope" | "network" | "server" | "unknown";
    message: string;
    status?: number;
}

export interface TokenStorage {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<void>;
    removeItem: (key: string) => Promise<void>;
}

const TOKEN_STORAGE_KEY = "@ula_monitors_field_token";

// Almacenamiento en memoria por defecto; pásale AsyncStorage o SecureStore en producción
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

interface UseAuthOptions {
    storage?: TokenStorage;
    requiredScope?: string;
}

export function useAuth(options: UseAuthOptions = {}) {
    const storage = options.storage ?? memoryStorage;
    const requiredScope = options.requiredScope ?? "field";

    const [token, setToken] = useState<string | null>(null);
    const [scope, setScope] = useState<string | null>(null);
    const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<AuthError | null>(null);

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
            setError(null);

            const cleanUsername = username.trim();
            const cleanPassword = password;

            if (!cleanUsername && !cleanPassword) {
                setError({
                    type: "validation",
                    message: "Ingresa tu usuario y contraseña.",
                });
                return null;
            }

            if (!cleanUsername) {
                setError({
                    type: "validation",
                    message: "El campo de usuario es obligatorio.",
                });
                return null;
            }

            if (!cleanPassword) {
                setError({
                    type: "validation",
                    message: "El campo de contraseña es obligatorio.",
                });
                return null;
            }

            setIsLoading(true);
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

            try {
                const body = new URLSearchParams({
                    username: cleanUsername,
                    password: cleanPassword,
                }).toString();

                const response = await fetch(`${API_BASE_URL}/token`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                        Accept: "application/json",
                    },
                    body,
                    signal: controller.signal,
                });

                let data: (TokenResponse & { detail?: unknown }) | null = null;
                const contentType = response.headers.get("content-type") ?? "";
                if (contentType.includes("application/json")) {
                    data = await response.json();
                }

                if (!response.ok) {
                    const backendDetail =
                        typeof data?.detail === "string" ? data.detail : null;

                    if (response.status === 401) {
                        setError({
                            type: "credentials",
                            status: 401,
                            message: backendDetail ?? "Usuario o contraseña inválidos.",
                        });
                        return null;
                    }

                    if (response.status === 403) {
                        setError({
                            type: "scope",
                            status: 403,
                            message:
                                backendDetail ??
                                "Tus credenciales no tienen permisos de técnico en terreno (scope inválido).",
                        });
                        return null;
                    }

                    if (response.status === 400 || response.status === 422) {
                        setError({
                            type: "validation",
                            status: response.status,
                            message: backendDetail ?? "Datos de inicio de sesión inválidos.",
                        });
                        return null;
                    }

                    if (response.status >= 500) {
                        setError({
                            type: "server",
                            status: response.status,
                            message:
                                "El servidor de ULA Monitors presentó un error interno. Intenta más tarde.",
                        });
                        return null;
                    }

                    setError({
                        type: "unknown",
                        status: response.status,
                        message:
                            backendDetail ??
                            `Error inesperado al autenticar (código ${response.status}).`,
                    });
                    return null;
                }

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

                await storage.setItem(TOKEN_STORAGE_KEY, data.access_token);
                setToken(data.access_token);
                return data.access_token;
            } catch (err: unknown) {
                if (err instanceof Error && err.name === "AbortError") {
                    setError({
                        type: "network",
                        message:
                            "Tiempo de espera agotado al conectar con la API. Revisa tu conexión a internet.",
                    });
                    return null;
                }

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
        [requiredScope, storage]
    );

    const logout = useCallback(async () => {
        setError(null);
        setToken(null);
        setScope(null);
        try {
            await storage.removeItem(TOKEN_STORAGE_KEY);
        } catch {
            // Ignorar fallo al limpiar storage local
        }
    }, [storage]);

    return {
        token,
        scope,
        isAuthenticated: Boolean(token),
        isRestoringSession,
        isLoading,
        error,
        login,
        logout,
        clearError,
    };
}