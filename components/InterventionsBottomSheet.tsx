// components/InterventionBottomSheet.tsx
// Panel inferior (bottom sheet) reutilizable:
//  muestra una lista de opciones seleccionables en un modal que sube desde abajo. Se usa para filtrar por centro y para ordenar los pendientes.
import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

export interface SheetOptionItem {
  id: string | number | null;
  title: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  count?: number;
}

interface InterventionBottomSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: SheetOptionItem[];
  selectedId: string | number | null;
  footerNote?: string;
  onSelect: (id: string | number | null) => void;
  onClose: () => void;
}

export function InterventionBottomSheet({
  visible,
  title,
  subtitle,
  options,
  selectedId,
  footerNote,
  onSelect,
  onClose,
}: InterventionBottomSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "rgba(0, 0, 0, 0.45)",
        }}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} />

        <View
          style={{
            maxHeight: "80%",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: "#ffffff",
            paddingHorizontal: 16,
            paddingBottom: 32,
            paddingTop: 12,
          }}
        >
          <View
            style={{
              marginBottom: 12,
              height: 6,
              width: 48,
              alignSelf: "center",
              borderRadius: 999,
              backgroundColor: "#d1d5db",
            }}
          />

          <View
            style={{
              marginBottom: 12,
              flexDirection: "row",
              alignItems: "flex-start",
              justifyContent: "space-between",
              paddingHorizontal: 4,
            }}
          >
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "700",
                  color: "#052e16",
                }}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  style={{
                    marginTop: 2,
                    fontSize: 12,
                    color: "#6b7280",
                  }}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>

            <Pressable
              onPress={onClose}
              style={{
                height: 32,
                width: 32,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 999,
                backgroundColor: "#edbfbf",
              }}
            >
              <Ionicons name="close" size={18} color="#14532d" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {options.map((opt) => {
              const isSelected = String(opt.id) === String(selectedId);
              return (
                <Pressable className="mb-2"
                  key={String(opt.id ?? "all")}
                  onPress={() => onSelect(opt.id)}
                  style={{
                    marginBottom: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    borderRadius: 16,
                    borderWidth: 1.5,
                    borderColor: isSelected ? "#ffffff" : "#ffffff",
                    backgroundColor: isSelected ? "#bff0e9" : "#f8fafcce",
                    padding: 14,
                  }}
                >
                  <View
                    style={{
                      marginRight: 12,
                      height: 40,
                      width: 40,
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 999,
                      backgroundColor: isSelected ? "#156162" : "#ffffff",
                    }}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={20}
                      color={isSelected ? "#ffffff" : "#14532d"}
                    />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "700",
                        color: "#052e16",
                      }}
                    >
                      {opt.title}
                    </Text>
                    {opt.subtitle ? (
                      <Text
                        style={{
                          fontSize: 12,
                          color: "#4b5563",
                        }}
                      >
                        {opt.subtitle}
                      </Text>
                    ) : null}
                  </View>

                  {typeof opt.count === "number" ? (
                    <View
                      style={{
                        marginRight: 8,
                        borderRadius: 999,
                        backgroundColor: "#105d5a",
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color: "#ffffff",
                        }}
                      >
                        {opt.count}
                      </Text>
                    </View>
                  ) : null}

                  <Ionicons
                    name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                    size={22}
                    color={isSelected ? "#105d5a" : "#9ca3af"}
                  />
                </Pressable>
              );
            })}

            {footerNote ? (
              <Text
                style={{
                  paddingHorizontal: 8,
                  paddingTop: 8,
                  fontSize: 12,
                  color: "#6b7280",
                }}
              >
                {footerNote}
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}