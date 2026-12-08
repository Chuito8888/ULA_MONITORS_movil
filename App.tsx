import React from "react";
import { Button, TextInput } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { LoginController, LoginRenderState } from "./components/Login";
import { TechnicianTabsNavigator } from "./navigation/TabsNavigator";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//Componente que representa la pantalla de inicio de sesión
function LoginScreen({ state }: { state: LoginRenderState }) {
  return (
    <SafeAreaView>
      <View>
        <Text>Iniciar sesión - Técnico en Terreno</Text>

        //No permite modificar si es que se está validando el inicio de sesión
        <TextInput
          placeholder="Usuario"
          value={state.username}
          onChangeText={state.setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!state.isLoading}
        />

        //Tampoco permite modificar si es que se está validando el inicio de sesión
        <TextInput
          placeholder="Contraseña"
          value={state.password}
          onChangeText={state.setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!state.isLoading}
        />

        //si es que ocurre un error en el inicio de sesión, muestra el tipo de error y el mensaje correspondiente
        {state.error ? (
          <View>
            <Text>
              Error ({state.error.type}): {state.error.message}
            </Text>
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

//Si se inicia la sesión, se muestra la navegación por pestañas, de lo contrario se muestra la pantalla de inicio de sesión
export default function App() {
  return (
    <LoginController>
      {(state) => {
        if (state.isRestoringSession) {
          return (
            <SafeAreaView>
              <Text>Restaurando sesión...</Text>
            </SafeAreaView>
          );
        }

        if (state.isAuthenticated) {
          return (
            <NavigationContainer>
              <TechnicianTabsNavigator
                token={state.token}
                onLogout={state.logout}
              />
            </NavigationContainer>
          );
        }

        return <LoginScreen state={state} />;
      }}
    </LoginController>
  );
}