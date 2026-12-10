import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { TechnicianTabParamList } from "../types/navigation";
import { InterventionsScreen } from "../screens/InterventionsScreen";
import { SitesScreen } from "../screens/SitesScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { JornadaProvider } from "../context/JornadaContext";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colores } from "../utils/colores";
import type { NombreIcono } from "../utils/formato";

//Componente que define la navegación por pestañas en la app
//Se divide en 3 secciones siendo intervenciones, centros y perfil del técnico

const Tab = createBottomTabNavigator<TechnicianTabParamList>();

// Ícono de cada pestaña: [activa, inactiva]
const ICONOS_PESTANAS: Record<
  keyof TechnicianTabParamList,
  [NombreIcono, NombreIcono]
> = {
  Interventions: ["clipboard", "clipboard-outline"],
  Sites: ["location", "location-outline"],
  Profile: ["person", "person-outline"],
};

interface TechnicianTabsNavigatorProps {
  token: string | null;
  onLogout: () => Promise<void> | void;
}

export function TechnicianTabsNavigator({
  token,
  onLogout,
}: TechnicianTabsNavigatorProps) {
  // JornadaProvider envuelve las pestañas para que el perfil se entere de lo que pasa en las otras pantallas
  return (
    <JornadaProvider token={token} onNoAutorizado={onLogout}>
      <Tab.Navigator
        initialRouteName="Interventions"
        // Íconos y el mismo verde de los encabezados en la pestaña activa
        screenOptions={({ route }) => ({
          tabBarActiveTintColor: colores.encabezado,
          tabBarInactiveTintColor: "#6b7280",
          tabBarLabelStyle: { fontWeight: "600" },
          tabBarStyle: { borderTopColor: colores.verdeSuave },
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={ICONOS_PESTANAS[route.name][focused ? 0 : 1]}
              size={size}
              color={color}
            />
          ),
        })}
      >
        <Tab.Screen
          name="Interventions"
          component={InterventionsScreen}
          options={{ title: "Intervenciones" }}
        />
        <Tab.Screen
          name="Sites"
          component={SitesScreen}
          // Centros dibuja su propio encabezado
          options={{ title: "Centros", headerShown: false }}
        />
        <Tab.Screen
          name="Profile"
          // El perfil dibuja su propio encabezado
          options={{ title: "Perfil", headerShown: false }}
        >
          {() => <ProfileScreen onLogout={onLogout} />}
        </Tab.Screen>
      </Tab.Navigator>
    </JornadaProvider>
  );
}