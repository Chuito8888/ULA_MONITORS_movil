// components/InterventionDetailView.tsx

// Vista de detalle de una intervención: muestra sus datos y el formulario para cerrarla (resultado + notas). 
// El cierre se envía tras una cuenta regresiva de 5 s que permite deshacer.
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ApiHookError,
  CloseInterventionPayload,
  Intervention,
  InterventionOutcome,
} from "../hooks/useInterventions";

const MAX_NOTES = 500;
const UNDO_SECONDS = 5;

const OUTCOME_OPTIONS: {
  value: InterventionOutcome;
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: "back_online",
    title: "Volvió a estar en línea",
    description: "El sensor o equipo recuperó su operación normal.",
    icon: "pulse-outline",
  },
  {
    value: "reconfigured",
    title: "Reconfigurado / Calibrado",
    description: "Se ajustaron parámetros, membrana o conexión en terreno.",
    icon: "options-outline",
  },
  {
    value: "replaced",
    title: "Equipo reemplazado",
    description: "Se sustituyó el sensor o componente defectuoso.",
    icon: "swap-horizontal-outline",
  },
  {
    value: "no_fault_found",
    title: "Sin falla detectada",
    description: "Se inspeccionó el punto y no presentaba anomalías.",
    icon: "search-outline",
  },
];

function formatDate(dateString?: string): string {
  if (!dateString) return "Fecha no disponible";
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return dateString;
  return d.toLocaleString("es-CL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DetailRow({
  icon,
  label,
  isLast = false,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isLast?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        paddingVertical: 14,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: "#f0fdf4",
      }}
    >
      <View
        style={{
          marginRight: 12,
          height: 36,
          width: 36,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 999,
          backgroundColor: "#238d99",
        }}
      >
        <Ionicons name={icon} size={18} color="#eff5f1" />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: "700",
            textTransform: "uppercase",
            letterSpacing: 0.6,
            color: "#6b7280",
          }}
        >
          {label}
        </Text>
        {children}
      </View>
    </View>
  );
}

interface InterventionDetailViewProps {
  intervention: Intervention;
  siteName:string;
  isClosing: boolean;
  apiError: ApiHookError | null;
  onClearError: () => void;
  onCloseIntervention: (
    id: string | number,
    payload: CloseInterventionPayload
  ) => Promise<boolean>;
  onBack: (closedSuccessfully?: boolean) => void;
}

export function InterventionDetailView({
  intervention,
  siteName,
  isClosing,
  apiError,
  onClearError,
  onCloseIntervention,
  onBack,
}: InterventionDetailViewProps) {
  const [outcome, setOutcome] = useState<InterventionOutcome | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"editing" | "waiting" | "submitting">(
    "editing"
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(UNDO_SECONDS);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isAlreadyClosed =
    apiError?.type === "conflict" || apiError?.type === "not_found";
  const isBusy = phase !== "editing" || isClosing;

  const clearTimers = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (isBusy) return true;
      onBack(false);
      return true;
    });
    return () => sub.remove();
  }, [isBusy, onBack]);

  const executeSubmit = async () => {
    clearTimers();
    if (!outcome) return;

    setPhase("submitting");
    const success = await onCloseIntervention(intervention.id, {
      outcome,
      notes: notes.trim() || undefined,
    });

    if (success) {
      onBack(true);
    } else {
      setPhase("editing");
    }
  };

  const handleUndo = () => {
    clearTimers();
    setPhase("editing");
    setSecondsLeft(UNDO_SECONDS);
  };

  const handleStartClose = () => {
    if (phase !== "editing") return;
    onClearError();

    if (!outcome) {
      setValidationError("Elige el resultado de la visita para poder cerrarla.");
      return;
    }

    setPhase("waiting");
    setSecondsLeft(UNDO_SECONDS);

    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);

    timerRef.current = setTimeout(() => {
      executeSubmit();
    }, UNDO_SECONDS * 1000);
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#baf5e7" }}
      edges={["top"]}
    >
      {/* Barra superior verde */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "#094a48",
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <Pressable
          disabled={isBusy}
          onPress={() => onBack(false)}
          style={{
            marginRight: 12,
            height: 36,
            width: 36,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 999,
            backgroundColor: "rgba(255,255,255,0.18)",
            opacity: isBusy ? 0.4 : 1,
          }}
        >
          <Ionicons name="arrow-back" size={20} color="#ffffff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#ffffff" }}>
            Intervención #{intervention.id}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Tarjeta de resumen */}
          <View className="shadow-xl" style={{
              borderRadius: 18,
              backgroundColor: "#ffffff",
              paddingHorizontal: 16,
              paddingBottom: 6,
              paddingTop: 16,
              borderWidth: 1,
              borderColor: "#ffffff",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  textTransform: "uppercase",
                  letterSpacing: 0.7,
                  color: "#0f0639",
                }}
              >
                Intervención #{intervention.id}
              </Text>
              <View
                style={{
                  borderRadius: 999,
                  backgroundColor: isAlreadyClosed ? "#e5e7eb" : "#fef3c7",
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: isAlreadyClosed ? "#374151" : "#92400e",
                  }}
                >
                  {isAlreadyClosed ? "Cerrada" : "Abierta"}
                </Text>
              </View>
            </View>

            <Text
              style={{
                marginTop: 6,
                fontSize: 22,
                fontWeight: "800",
                color: "#052e16",
              }}
            >
              {siteName || intervention.site_name ||
                (intervention.site_id
                  ? `Centro #${intervention.site_id}`
                  : "Centro sin especificar")}
            </Text>
            <Text style={{ marginBottom: 8, fontSize: 13, color: "#6b7280" }}>
              Abierta el {formatDate(intervention.opened_at ?? intervention.created_at)}
            </Text>

            <DetailRow icon="hardware-chip-outline" label="Sensor afectado">
              {intervention.sensor_name || intervention.sensor_id ? (
                <Text
                  style={{
                    marginTop: 2,
                    fontSize: 15,
                    fontWeight: "700",
                    color: "#052e16",
                  }}
                >
                  {intervention.sensor_name ??
                    `Sensor #${intervention.sensor_id}`}
                </Text>
              ) : (
                <View
                  style={{
                    marginTop: 4,
                    alignSelf: "flex-start",
                    borderRadius: 8,
                    backgroundColor: "#f0fdf4",
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: "#166534",
                    }}
                  >
                    Revisión general del centro
                  </Text>
                </View>
              )}
            </DetailRow>

            <DetailRow icon="chatbox-ellipses-outline" label="Motivo">
              <Text
                style={{
                  marginTop: 2,
                  fontSize: 15,
                  lineHeight: 22,
                  color: "#1f2937",
                }}
              >
                {intervention.reason?.trim() || "Sin motivo especificado."}
              </Text>
            </DetailRow>

            <DetailRow icon="person-outline" label="Abierta por" isLast>
              <Text
                style={{
                  marginTop: 2,
                  fontSize: 15,
                  fontWeight: "700",
                  color: "#052e16",
                }}
              >
                {intervention.opened_by ?? "Sistema / Panel"}
              </Text>
              <Text style={{ fontSize: 12, color: "#6b7280" }}>
                {formatDate(intervention.opened_at ?? intervention.created_at)}
              </Text>
            </DetailRow>
          </View>

          {/* Tarjeta de formulario de cierre */}
          <View className="shadow-xl" style={{
              borderRadius: 18,
              marginTop: 16,
              backgroundColor: "#ffffff",
              padding: 16,
              borderWidth: 1,
              borderColor: "#ffffff",
            }}
          >
            <Text
              style={{ fontSize: 18, fontWeight: "700", color: "#052e16" }}
            >
              Cerrar intervención
            </Text>

            {OUTCOME_OPTIONS.map((opt) => {
              const selected = outcome === opt.value;
              const disabled = isAlreadyClosed || isBusy;

              return (
                <Pressable
                  key={opt.value}
                  disabled={disabled}
                  onPress={() => {
                    setOutcome(opt.value);
                    setValidationError(null);
                  }}
                  className= "shadow-md"
                  style={{
                    marginBottom: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: selected ? "#23997f" : "#ffffff",
                    backgroundColor: selected ? "#f0f8fd" : "#ffffff",
                    padding: 12,
                    opacity: disabled ? 0.5 : 1,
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
                      backgroundColor: selected ? "#238d99" : "#dcfcf4",
                    }}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={20}
                      color={selected ? "#ffffff" : "#062a13"}
                    />
                  </View>

                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: "700",
                        color: "#052e16",
                      }}
                    >
                      {opt.title}
                    </Text>
                    <Text style={{ fontSize: 12, color: "#4b5563" }}>
                      {opt.description}
                    </Text>
                  </View>

                  <Ionicons
                    name={selected ? "radio-button-on" : "radio-button-off"}
                    size={22}
                    color={selected ? "#238d99" : "#9ca3af"}
                  />
                </Pressable>
              );
            })}

            {validationError ? (
              <View
                style={{
                  marginTop: 4,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <Ionicons name="alert-circle" size={16} color="#dc2626" />
                <Text
                  style={{
                    marginLeft: 6,
                    flex: 1,
                    fontSize: 13,
                    fontWeight: "600",
                    color: "#dc2626",
                  }}
                >
                  {validationError}
                </Text>
              </View>
            ) : null}

            <Text
              style={{
                marginTop: 14,
                fontSize: 13,
                fontWeight: "700",
                color: "#052e16",
              }}
            >
              Notas (opcional)
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={MAX_NOTES}
              editable={!isBusy && !isAlreadyClosed}
              placeholder="Ej: se limpió la membrana y se recalibró con sonda portátil."
              placeholderTextColor="#9ca3af"
              textAlignVertical="top"
              style={{
                marginTop: 6,
                minHeight: 96,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: "#ffffff",
                backgroundColor: "#f9fafb",
                padding: 12,
                fontSize: 15,
                color: "#052e16",
                opacity: isBusy || isAlreadyClosed ? 0.6 : 1,
              }}
            />
            <Text
              style={{
                marginTop: 4,
                alignSelf: "flex-end",
                fontSize: 12,
                color: "#6b7280",
              }}
            >
              {notes.length}/{MAX_NOTES}
            </Text>

            {apiError ? (
              <View
                style={{
                  marginTop: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#fecaca",
                  backgroundColor: "#fef2f2",
                  padding: 14,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Ionicons name="warning-outline" size={18} color="#b91c1c" />
                  <Text
                    style={{
                      marginLeft: 8,
                      fontWeight: "700",
                      color: "#991b1b",
                    }}
                  >
                    No se pudo completar el cierre
                  </Text>
                </View>
                <Text style={{ marginTop: 4, fontSize: 13, color: "#b91c1c" }}>
                  {apiError.message}
                </Text>
                {isAlreadyClosed ? (
                  <Pressable
                    onPress={() => onBack(true)}
                    style={{
                      marginTop: 12,
                      alignItems: "center",
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: "#fca5a5",
                      backgroundColor: "#ffffff",
                      paddingVertical: 10,
                    }}
                  >
                    <Text style={{ fontWeight: "700", color: "#991b1b" }}>
                      Volver a pendientes
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {phase === "waiting" ? (
              <View
                style={{
                  marginTop: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#ffffff",
                  backgroundColor: "#dfedee",
                  padding: 12,
                }}
              >
                <ActivityIndicator color="#15803d" />
                <Text
                  style={{
                    marginLeft: 12,
                    flex: 1,
                    fontSize: 13,
                    fontWeight: "500",
                    color: "#052e16",
                  }}
                >
                  Enviando cierre en {secondsLeft}s…
                </Text>
                <Pressable
                  onPress={handleUndo}
                  style={{
                    marginLeft: 8,
                    borderRadius: 8,
                    backgroundColor: "#238d99",
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      textTransform: "uppercase",
                      color: "#ffffff",
                    }}
                  >
                    Deshacer
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                disabled={isBusy || isAlreadyClosed}
                onPress={handleStartClose}
                style={{
                  marginTop: 16,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  backgroundColor:
                    isBusy || isAlreadyClosed ? "#238d99" : "#238d99",
                  paddingVertical: 14,
                }}
              >
                {phase === "submitting" || isClosing ? (
                  <ActivityIndicator
                    color="#ffffff"
                    style={{ marginRight: 8 }}
                  />
                ) : (
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={20}
                    color="#ffffff"
                    style={{ marginRight: 6 }}
                  />
                )}
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "700",
                    color: "#ffffff",
                  }}
                >
                  {phase === "submitting" || isClosing
                    ? "Cerrando…"
                    : "Cerrar intervención"}
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}