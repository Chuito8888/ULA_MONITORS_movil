import React from "react";
import { Button, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
interface ProfileScreenProps {
  token: string | null;
  onLogout: () => Promise<void> | void;
}
//Pantalla Base para la sección de Perfil del técnico
//Contiene la lógica de la sección de Perfil que se mostrará en la pestaña correspondiente de la aplicación
//Además contiene el botón para cerrar sesión, que llama a la función onLogout pasada como prop
export function ProfileScreen({ token, onLogout }: ProfileScreenProps) {
  return (
    <SafeAreaView>
      <View>
        <Text>Perfil del técnico</Text>
        <Text>Aquí va el perfil del técnico.</Text>
        {token ? <Text numberOfLines={1}>Sesión activa (JWT listo)</Text> : null}
        <Button title="Cerrar sesión" onPress={onLogout} />
      </View>
    </SafeAreaView>
  );
}