import React from "react";
import { SafeAreaView, Text, View } from "react-native";

//Pantalla Base para la sección de Centros del técnico
//Contiene la lógica de la sección de Centros que se mostrará en la pestaña correspondiente de la aplicación
//También estará la posibilidad de añadir un sensor en esta sección
export function SitesScreen() {
  return (
    <SafeAreaView>
      <View>
        <Text>Centros</Text>
        <Text>Aquí van los centros.</Text>
      </View>
    </SafeAreaView>
  );
}