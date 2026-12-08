import React from "react";
import {
  Button,
  SafeAreaView,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  LoginController,
  LoginRenderState,
} from "./components/Login";

function LoginScreen({ state }: { state: LoginRenderState }) {
  if (state.isRestoringSession) {
    return (
      <SafeAreaView>
        <Text>Restaurando sesión...</Text>
      </SafeAreaView>
    );
  }

  if (state.isAuthenticated) {
    return (
      <SafeAreaView>
        <View>
          <Text>Sesión iniciada correctamente.</Text>
          <Text selectable>Token: {state.token}</Text>
          <Button title="Cerrar sesión" onPress={state.logout} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView>
      <View>
        <Text>Iniciar sesión - Técnico en Terreno</Text>

        <TextInput
          placeholder="Usuario"
          value={state.username}
          onChangeText={state.setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!state.isLoading}
        />

        <TextInput
          placeholder="Contraseña"
          value={state.password}
          onChangeText={state.setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!state.isLoading}
        />

        {state.error ? (
          <View>
            <Text>Error ({state.error.type}): {state.error.message}</Text>
          </View>
        ) : null}

        <Button
          title={state.isLoading ? "Validando..." : "Ingresar"}
          onPress={state.submitLogin}
          disabled={state.isLoading}
        />
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <LoginController
      onSuccess={(token) => {
        console.log("Login OK, token recibido:", token);
      }}
    >
      {(state) => <LoginScreen state={state} />}
    </LoginController>
  );
}