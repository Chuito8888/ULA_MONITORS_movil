import React from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//Pantalla Base para la sección de Intervenciones del técnico
//Contiene la lógica de la sección de Intervenciones que se mostrará en la pestaña correspondiente de la aplicación
export function InterventionsScreen() {
  return (
    <SafeAreaView>
      <View>
        <Text>Intervenciones pendientes</Text>
        <Text>Aquí van las intervenciones pendientes.</Text>
      </View>
    </SafeAreaView>
  );
}