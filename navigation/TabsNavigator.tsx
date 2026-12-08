import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { TechnicianTabParamList } from "../types/navigation";
import { InterventionsScreen } from "../screens/InterventionsScreen";
import { SitesScreen } from "../screens/SitesScreen";
import { ProfileScreen } from "../screens/ProfileScreen";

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
  return (
    <Tab.Navigator initialRouteName="Interventions">
      <Tab.Screen
        name="Interventions"
        component={InterventionsScreen}
        options={{ title: "Intervenciones" }}
      />
      <Tab.Screen
        name="Sites"
        component={SitesScreen}
        options={{ title: "Centros" }}
      />
      <Tab.Screen
        name="Profile"
        options={{ title: "Perfil" }}
      >
        {() => <ProfileScreen token={token} onLogout={onLogout} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}