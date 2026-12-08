import React, { useCallback, useState } from "react";
import { AuthError, TokenStorage, useAuth } from "../hooks/useAuth";
//Componente Login para el inicio de sesión
//Requiere de useAuth.tsx para el manejo de la autenticación y almacenamiento del token

//Define la interfaz LoginRenderState que describe el estado y las funciones que se pasan a los hijos del componente Login
export interface LoginRenderState {
    username: string;
    password: string;
    setUsername: (value: string) => void;
    setPassword: (value: string) => void;
    submitLogin: () => Promise<string | null>;
    isLoading: boolean;
    isRestoringSession: boolean;
    isAuthenticated: boolean;
    token: string | null;
    error: AuthError | null;
    clearError: () => void;
    logout: () => Promise<void>;
}

//Define la interfaz LoginControllerProps que describe las propiedades que recibe el componente Login
interface LoginControllerProps {
    storage?: TokenStorage;
    requiredScope?: string;
    onSuccess?: (token: string) => void;
    children: (state: LoginRenderState) => React.ReactNode;
}

//Componente LoginController que maneja el estado de autenticación y proporciona funciones para iniciar sesión, cerrar sesión y manejar errores
export function LoginController({
    storage,
    requiredScope,
    onSuccess,
    children,
}: LoginControllerProps) {
    const [username, setUsername] = useState<string>("");
    const [password, setPassword] = useState<string>("");

    const {
        token,
        isAuthenticated,
        isRestoringSession,
        isLoading,
        error,
        login,
        logout,
        clearError,
    } = useAuth({ storage, requiredScope });

    //Funciones para manejar los cambios en el nombre de usuario y la contraseña, y limpiar errores si es necesario
    const handleSetUsername = useCallback(
        (value: string) => {
            if (error) clearError();
            setUsername(value);
        },
        [error, clearError]
    );

    const handleSetPassword = useCallback(
        (value: string) => {
            if (error) clearError();
            setPassword(value);
        },
        [error, clearError]
    );

    //Función para enviar el formulario de inicio de sesión, que llama a la función login y maneja el token recibido
    const submitLogin = useCallback(async () => {
        const receivedToken = await login(username, password);
        if (receivedToken && onSuccess) {
            onSuccess(receivedToken);
        }
        return receivedToken;
    }, [login, username, password, onSuccess]);

    // Renderiza los hijos del componente LoginController pasando el estado y las funciones necesarias para manejar la autenticación
    return (
        <>
            {children({
                username,
                password,
                setUsername: handleSetUsername,
                setPassword: handleSetPassword,
                submitLogin,
                isLoading,
                isRestoringSession,
                isAuthenticated,
                token,
                error,
                clearError,
                logout,
            })}
        </>
    );
}