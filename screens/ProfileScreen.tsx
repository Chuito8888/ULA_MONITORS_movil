import React from "react";
import { Button, SafeAreaView, Text, View } from "react-native";

interface ProfileScreenProps {
  token: string | null;
  onLogout: () => Promise<void> | void;
}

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