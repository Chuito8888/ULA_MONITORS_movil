import React, { useCallback, useState } from "react";
import { AuthError, TokenStorage, useAuth } from "../hooks/useAuth";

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

interface LoginControllerProps {
    storage?: TokenStorage;
    requiredScope?: string;
    onSuccess?: (token: string) => void;
    children: (state: LoginRenderState) => React.ReactNode;
}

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

    const submitLogin = useCallback(async () => {
        const receivedToken = await login(username, password);
        if (receivedToken && onSuccess) {
            onSuccess(receivedToken);
        }
        return receivedToken;
    }, [login, username, password, onSuccess]);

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