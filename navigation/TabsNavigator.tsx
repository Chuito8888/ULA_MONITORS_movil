import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { TechnicianTabParamList } from "../types/navigation";
import { InterventionsScreen } from "../screens/InterventionsScreen";
import { SitesScreen } from "../screens/SitesScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { JornadaProvider } from "../context/JornadaContext";

//Componente que define la navegación por pestañas en la app
//Se divide en 3 secciones siendo intervenciones, centros y perfil del técnico

const Tab = createBottomTabNavigator<TechnicianTabParamList>();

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
      <Tab.Navigator initialRouteName="Interventions">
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