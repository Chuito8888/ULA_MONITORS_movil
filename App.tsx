import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView, useSafeAreaInsets, SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { LoginController, LoginRenderState } from "./components/Login";
import { TechnicianTabsNavigator } from "./navigation/TabsNavigator";
import "./global.css";

// Colores hexadecimales usados en íconos vectoriales y ActivityIndicator
const ICON_COLORS = {
  brandDark: "#0b241d",
  brandLight: "#8ab4a6",
  brandGray: "#c8d1d9",
  dangerText: "#fecaca",
};

interface CampoLoginProps extends Omit<TextInputProps, "className"> {//Hereda los props de TextInputProps, pero omite className para poder usar TailwindCSS
  inputRef?: React.RefObject<TextInput | null>;
  icono: React.ComponentProps<typeof Ionicons>["name"];
  errorMensaje?: string | null; //Texto de error bajo el campo de input
  derecha?: React.ReactNode; //Se usa para mostrar el botó de mostrar contraseña
}

// Campo tipo píldora con ícono circular a la izquierda
// Da forma a los inputs para el LoginScreen, con ícono a la izquierda y mensaje de error debajo del campo
function CampoLogin({
  inputRef,
  icono,
  errorMensaje = null,
  derecha = null,
  ...props
}: CampoLoginProps) {
  return (
    <View className="mt-5">
      <View
        className={`h-14 flex-row items-center rounded-full border-2 bg-brand/80 ${errorMensaje ? "border-red-400" : "border-transparent"
          }`}
      >
        <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-brand-gray">
          <Ionicons name={icono} size={24} color={ICON_COLORS.brandDark} />
        </View>
        <TextInput
          ref={inputRef}
          placeholderTextColor="rgba(200, 209, 217, 0.85)"
          className="h-12 flex-1 px-4 text-base font-bold tracking-wider text-white"
          {...props}
        />
        {derecha}
      </View>
      {errorMensaje ? (
        <View className="mt-2 flex-row items-center pl-16">
          <Ionicons name="alert-circle" size={15} color={ICON_COLORS.dangerText} />
          <Text className="ml-1.5 text-sm font-medium text-red-200">
            {errorMensaje}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// Componente que representa la pantalla de inicio de sesión usando el estado real de LoginController
function LoginScreen({ state }: { state: LoginRenderState }) { //recibe el objeto state pasado por el LoginController
  const insets = useSafeAreaInsets(); //Obtiene los márgenes de la pantalla
  const [verClave, setVerClave] = useState<boolean>(false);//Oculta la contraseña por defecto
  const claveRef = useRef<TextInput | null>(null);

  const handleIngresar = async () => {
    if (state.isLoading) return;//La función se corta si ya hay una petición en curso
    Keyboard.dismiss();//Oculta el teclado al presionar el botón de ingresar
    await state.submitLogin();//Dispara el login a través del controlador->hook
  };

  // Separa errores de validación de campos vacíos frente a errores de API/red/scope
  const esErrorCamposVacios =
    state.error?.type === "validation" && !state.error.status;

  return (
    <View className="flex-1 bg-brand-dark">
      {/* Círculos decorativos de fondo (en una capa recortada aparte) */}
      <View className="absolute inset-0 overflow-hidden" pointerEvents="none">
        <View className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand/20" />
        <View className="absolute -bottom-40 -right-24 h-96 w-96 rounded-full bg-brand-light/10" />
      </View>

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 24,
            paddingTop: insets.top + 24,
            paddingBottom: insets.bottom + 24,
          }}
        >
          {/* Portada */}
          <View className="items-center">
            <Image
              source={require("./assets/logo.png")}
              accessibilityLabel="Logo de ULA Monitor"
              className="h-36 w-36 rounded-full border-[6px] border-brand-gray/20"
            />
            <Text className="mt-5 text-4xl font-bold tracking-wide text-brand-gray">
              ULA MONITOR
            </Text>
          </View>

          {/* Formulario */}
          <View className="mt-10">
            <Text
              className="text-2xl font-extrabold tracking-wider text-brand-gray"
              accessibilityRole="header"
            >
              INICIAR SESIÓN
            </Text>
          </View>

          {/* Banner de error general (credenciales, scope, red, servidor o validación API) */}
          {state.error && !esErrorCamposVacios ? (
            <View
              accessibilityRole="alert"
              className="mt-5 flex-row rounded-xl border border-red-400 bg-red-500/20 p-3"
            >
              <Ionicons
                name="alert-circle"
                size={20}
                color={ICON_COLORS.dangerText}
              />
              <View className="ml-2 flex-1">
                <Text className="font-bold text-red-100">
                  Error ({state.error.type})
                </Text>
                <Text className="mt-0.5 text-sm leading-5 text-red-100">
                  {state.error.message}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Campo Usuario */}
          <CampoLogin
            icono="person"
            placeholder="Usuario"
            value={state.username}
            onChangeText={state.setUsername}
            errorMensaje={
              !state.username.trim() && state.error?.type === "validation"
                ? state.error.message
                : null
            }
            editable={!state.isLoading}
            maxLength={25}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => claveRef.current?.focus()}
          />

          {/* Campo Contraseña */}
          <CampoLogin
            inputRef={claveRef}
            icono="lock-closed"
            placeholder="Contraseña"
            value={state.password}
            onChangeText={state.setPassword}
            errorMensaje={
              state.username.trim() &&
                !state.password &&
                state.error?.type === "validation"
                ? state.error.message
                : null
            }
            editable={!state.isLoading}
            maxLength={25}
            secureTextEntry={!verClave}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleIngresar}
            derecha={
              <Pressable
                onPress={() => setVerClave((v) => !v)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={
                  verClave ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                className="mr-4 rounded-full p-1"
              >
                <Ionicons
                  name={verClave ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color={ICON_COLORS.brandGray}
                />
              </Pressable>
            }
          />

          {/* Botón principal */}
          <Pressable
            onPress={handleIngresar}
            disabled={state.isLoading}
            accessibilityRole="button"
            accessibilityState={{ busy: state.isLoading }}
            className="mt-8 h-14 w-56 flex-row items-center justify-center self-center rounded-xl bg-brand-gray active:bg-white"
          >
            {state.isLoading ? (
              <ActivityIndicator color={ICON_COLORS.brandDark} />
            ) : null}
            <Text
              className={`text-lg font-extrabold tracking-wider text-brand-dark ${state.isLoading ? "ml-2" : ""
                }`}
            >
              {state.isLoading ? "INGRESANDO" : "INGRESAR"}
            </Text>
          </Pressable>

          <Text className="mt-10 text-center text-xs text-brand-light">
            Conectado al servidor de ULA Monitors
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// Si se inicia la sesión, se muestra la navegación por pestañas; de lo contrario, se muestra el login estilizado
export default function App() {
  return (
    <SafeAreaProvider>
      <LoginController>
        {(state) => {
          if (state.isRestoringSession) {
            return (
              <SafeAreaView className="flex-1 items-center justify-center bg-brand-dark">
                <ActivityIndicator size="large" color={ICON_COLORS.brandLight} />
                <Text className="mt-3 text-base text-brand-gray">
                  Restaurando sesión...
                </Text>
              </SafeAreaView>
            );
          }

          if (state.isAuthenticated) {
            return (
              <NavigationContainer>
                <TechnicianTabsNavigator //Renderiza la navegación por pestañas si el usuario está autenticado
                  token={state.token}
                  onLogout={state.logout}
                />
              </NavigationContainer>
            );
          }

          return <LoginScreen state={state} />;
        }}
      </LoginController>
    </SafeAreaProvider>
  );
}