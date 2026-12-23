// screens/InterventionsScreen.tsx
// Pantalla 'Pendientes' del técnico: lista las intervenciones abiertas, permite filtrarlas por centro,
// ordenarlas y abrir el detalle para cerrarlas.
import { colores, sombraSuave } from '../utils/colores';
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Intervention,
  useInterventions,
} from "../hooks/useInterventions";
import { useSites } from "../hooks/useSites";
import {
  InterventionBottomSheet,
  SheetOptionItem,
} from "../components/InterventionsBottomSheet";
import { InterventionDetailView } from "../components/InterventionDetailView";

// Formas de ordenar la lista: más antiguas, más recientes o agrupadas por centro.
type SortOrder = "oldest" | "newest" | "site";
// Opciones del panel de orden: valor interno, textos que se muestran e ícono.
const SORT_OPTIONS: {
  value: SortOrder;
  title: string;
  shortLabel: string;
  detail: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
    {
      value: "oldest",
      title: "Más antiguas primero",
      shortLabel: "Más antiguas",
      detail: "",
      icon: "hourglass-outline",
    },
    {
      value: "newest",
      title: "Más recientes primero",
      shortLabel: "Más recientes",
      detail: "",
      icon: "time-outline",
    },
    {
      value: "site",
      title: "Por centro",
      shortLabel: "Por centro",
      detail: "",
      icon: "location-outline",
    },
  ];
// Convierte una fecha en milisegundos para poder compararla; si falta o no es válida devuelve 0.
function getTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = new Date(dateStr).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}
// Texto relativo corto ('hace 5 min', 'hace 2 h', 'hace 3 d') para saber cuánto lleva abierta una intervención.
function timeAgo(dateStr?: string): string {
  const ts = getTimestamp(dateStr);
  if (!ts) return "";
  const diffMin = Math.max(1, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} d`;
}
// El token de sesión llega desde fuera (lo guarda el login).
interface InterventionsScreenProps {
  token: string | null;
}
// Pantalla principal de pendientes: alterna entre la lista y el detalle de una intervención.
export function InterventionsScreen({ token }: InterventionsScreenProps) {
   // Datos y acciones de las intervenciones abiertas: lista, filtro por centro, estados de carga y cierre, error, y funciones para recargar y cerrar.
  const {
    interventions,
    selectedSiteId,
    setSiteFilter,
    isLoading,
    isClosing,
    error,
    fetchOpenInterventions,
    closeIntervention,
    clearError,
  } = useInterventions({ token });
// Lista de centros: sirve para mostrar nombres y para llenar el filtro.
  const { sites } = useSites({ token });
// Estado local de la pantalla: orden actual, panel abierto (centro u orden), refresco manual, intervención elegida y mensaje de éxito.
  const [sortOrder, setSortOrder] = useState<SortOrder>("oldest");
  const [activeSheet, setActiveSheet] = useState<"site" | "sort" | null>(null);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedIntervention, setSelectedIntervention] =
    useState<Intervention | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
// Diccionario id -> nombre de centro, para buscar nombres rápido sin recorrer la lista cada vez.
  const siteNameById = useMemo(() => {
    const map: Record<string, string> = {};
    sites.forEach((s) => {
      if (s.id !== undefined && s.id !== null && s.name) {
        map[String(s.id)] = s.name;
      }
    });
    return map;
  }, [sites]);
 // Nombre del centro de una intervención: usa el que trae la API; si no, lo busca por id; como último recurso muestra 'Centro #id'.
  const getSiteName = (item: Intervention): string => {
    if (item.site_name && item.site_name.trim().length > 0) {
      return item.site_name;
    }
    if (item.site_id !== undefined && item.site_id !== null) {
      return siteNameById[String(item.site_id)] ?? `Centro #${item.site_id}`;
    }
    return "Centro";
  };
// Copia ordenada de la lista según el criterio elegido (no se modifica el arreglo original).
  const sortedInterventions = useMemo(() => {
    const copy = [...interventions];
    return copy.sort((a, b) => {
      const dateA = a.created_at ?? a.opened_at;
      const dateB = b.created_at ?? b.opened_at;
      if (sortOrder === "newest") {
        return getTimestamp(dateB) - getTimestamp(dateA);
      }
      if (sortOrder === "site") {
        const nameA = getSiteName(a);
        const nameB = getSiteName(b);
        return (
          nameA.localeCompare(nameB) ||
          getTimestamp(dateA) - getTimestamp(dateB)
        );
      }
      return getTimestamp(dateA) - getTimestamp(dateB);
    });
  }, [interventions, sortOrder, siteNameById]);

 // Gesto de 'deslizar para actualizar': vuelve a pedir las pendientes respetando el filtro de centro.
  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchOpenInterventions(selectedSiteId);
    setRefreshing(false);
  };
// Muestra un mensaje breve y lo oculta solo a los 3,5 segundos (si no apareció otro mensaje mientras tanto).
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3500);
  };
// Si hay una intervención elegida se muestra su detalle en lugar de la lista.
  if (selectedIntervention) {
    return (
      <InterventionDetailView
        intervention={selectedIntervention}
        siteName={getSiteName(selectedIntervention)}
        isClosing={isClosing}
        apiError={error}
        onClearError={clearError}
        onCloseIntervention={closeIntervention}
        onBack={(closedSuccessfully) => {
          const closedId = selectedIntervention.id;
          clearError();
          setSelectedIntervention(null);
          if (closedSuccessfully) {
            showToast(`Intervención #${closedId} cerrada correctamente.`);
          }
        }}
      />
    );
  }
// Opciones del panel de centros: 'Todos los centros' (id null) más los centros ordenados por nombre.
  const siteOptions: SheetOptionItem[] = [
    {
      id: null,
      title: "Todos los centros",
      icon: "apps-outline",
      count: selectedSiteId === null ? interventions.length : undefined,
    },
    ...sites
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((site) => ({
        id: site.id,
        title: site.name,
        icon: "location-outline" as const,
      })),
  ];
// Opciones del panel de orden, adaptadas al formato que espera el panel.
  const sortSheetOptions: SheetOptionItem[] = SORT_OPTIONS.map((opt) => ({
    id: opt.value,
    title: opt.title,
    subtitle: opt.detail,
    icon: opt.icon,
  }));
// Texto del botón de filtro: nombre del centro activo o 'Todos los centros'.
  const currentSiteLabel =
    selectedSiteId !== null
      ? siteNameById[String(selectedSiteId)] ?? `Centro #${selectedSiteId}`
      : "Todos los centros";
 // Criterio de orden activo (si no se encuentra, usa el primero).
  const currentSort =
    SORT_OPTIONS.find((o) => o.value === sortOrder) ?? SORT_OPTIONS[0];
// Subtítulo con el conteo de pendientes (con singular y plural). Ojo: por ahora no se usa en el JSX, así que no se ve en pantalla.
  const subtitle = isLoading
    ? "Cargando tu trabajo pendiente…"
    : `${interventions.length} ${interventions.length === 1
      ? "intervención abierta"
      : "intervenciones abiertas"
    }`;

  return (
 // Estructura: cabecera con filtros, lista de pendientes, mensaje de éxito (toast) y los dos paneles inferiores.

    <SafeAreaView className="flex-1 bg-[#eef6f0]" edges={["top"]} style={{ backgroundColor: colores.fondo }}>
      {/* Cabecera con filtros superiores */}
      <View className="rounded-b-[20px] bg-[#094a48] px-4 pb-3.5 pt-3" style={{
        backgroundColor: "#094a48", borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
      }}>
        <Text className="text-2xl font-extrabold text-white">Pendientes</Text>

        {/* Barra superior de filtros */}
        <View className="mt-5 flex-row gap-2" style={{
          marginTop: 12,
          marginBottom: 12,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        }}>
          <Pressable
            onPress={() => setActiveSheet("site")}
            className="flex-row items-center px-3.5 py-2"
            style={{
              borderRadius: 999,
              backgroundColor:
                selectedSiteId !== null ? "#ffffff" : "rgba(255,255,255,0.16)",
            }}
          >
            <Ionicons
              name="location-outline"
              size={15}
              color={selectedSiteId !== null ? "#14532d" : "#ffffff"}
            />
            <Text
              numberOfLines={1}
              className={`ml-1.5 max-w-[150px] text-xs font-bold ${selectedSiteId !== null ? "text-green-950" : "text-white"
                }`}
            >
              {currentSiteLabel}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={selectedSiteId !== null ? "#14532d" : "#dcfce7"}
              className="ml-1"
            />
          </Pressable>

          <Pressable
            onPress={() => setActiveSheet("sort")}
            className="flex-row items-center px-3.5 py-2"
            style={{
              borderRadius: 999,
              backgroundColor: "rgba(255,255,255,0.16)",
            }}
          >
            <Ionicons name="swap-vertical" size={15} color="#ffffff" />
            <Text className="ml-1.5 text-xs font-bold text-white">
              {currentSort.shortLabel}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color="#dcfce7"
              className="ml-1"
            />
          </Pressable>
        </View>
      </View>

      {/* Lista de intervenciones */}
      <FlatList
        data={isLoading && !refreshing ? [] : sortedInterventions}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 28, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#15803d"]}
            tintColor="#15803d"
          />
        }
        renderItem={({ item }) => {
          const itemDate = item.created_at ?? item.opened_at;
          return (
            <Pressable
              onPress={() => {
                clearError();
                setSelectedIntervention(item);
              }}
              className="mb-3 rounded-2xl border border-green-100 border-l-4 border-l-[#076c67] bg-white p-4" 
              style={{
                marginBottom: 12,
                padding: 16,
                backgroundColor: "#ffffff",
                borderRadius: 16,
                borderWidth: 0,
                borderLeftWidth: 4,
                borderLeftColor: "#10685b",
                shadowColor: "#052e16",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.06,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View className="flex-row items-center justify-between" style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}>
                <View className="flex-row items-center">
                  <Text className="text-xs font-extrabold uppercase text-green-700">
                    #{item.id}
                  </Text>
                  {itemDate ? (
                    <Text className="ml-2 text-xs text-gray-500">
                      · {timeAgo(itemDate)}
                    </Text>
                  ) : null}
                </View>

                <View className="rounded-full bg-[#17a892] px-2.5 py-0.5" style={{
                  borderRadius: 999, // Usa 999 para cápsula completa, o 8 / 10 si lo prefieres más rectangular con esquinas redondeadas
                  backgroundColor: "#f6fec3"
                }}>
                  <Text className="text-[11px] font-bold text-[#e8f3f0]" style={{ color: "#033d29" }}>
                    Abierta
                  </Text>
                </View>
              </View>

              <Text className="mt-1.5 text-lg font-bold text-green-950">
                {getSiteName(item)}
              </Text>

              <View className="mt-1 flex-row items-center">
                <Ionicons
                  name="hardware-chip-outline"
                  size={14}
                  color="#15803d"
                />
                <Text className="ml-1.5 text-xs font-semibold text-gray-600">
                  {item.sensor_name ??
                    (item.sensor_id
                      ? `Sensor #${item.sensor_id}`
                      : "Revisión general del centro")}
                </Text>
              </View>

              {item.reason ? (
                <Text
                  numberOfLines={2}
                  className="mt-2.5 rounded-xl bg-green-50 p-2.5 text-sm text-gray-800"
                >
                  {item.reason}
                </Text>
              ) : null}

              <View className="mt-3 flex-row items-center justify-between border-t border-green-50 pt-2.5">
                <Text className="text-xs text-gray-500">
                  Por {item.opened_by ?? "Panel"}
                </Text>
                <View className="flex-row items-center">
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color="#073819"
                    className="ml-0.5"
                  />
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={() => {
          if (isLoading && !refreshing) {
            return (
              <View className="flex-1 items-center justify-center py-12">
                <ActivityIndicator size="large" color="#15803d" />
                <Text className="mt-3 text-sm font-medium text-gray-600">
                  Cargando intervenciones abiertas…
                </Text>
              </View>
            );
          }

          if (error) {
            return (
              <View className="flex-1 items-center justify-center px-6 py-12">
                <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-red-100">
                  <Ionicons
                    name="cloud-offline-outline"
                    size={28}
                    color="#dc2626"
                  />
                </View>
                <Text className="text-center text-lg font-bold text-green-950">
                  No se pudieron cargar
                </Text>
                <Text className="mt-1 text-center text-sm text-gray-600">
                  {error.message}
                </Text>
                <Pressable
                  onPress={handleRefresh}
                  className="mt-4 rounded-xl bg-green-700 px-5 py-2.5"
                >
                  <Text className="font-bold text-white">Reintentar</Text>
                </Pressable>
              </View>
            );
          }

          if (selectedSiteId !== null) {
            return (
              <View className="flex-1 items-center justify-center px-6 py-12">
                <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-green-100">
                  <Ionicons name="location-outline" size={28} color="#15803d" />
                </View>
                <Text className="text-center text-lg font-bold text-green-950">
                  Sin pendientes en {currentSiteLabel}
                </Text>
                <Text className="mt-1 text-center text-sm text-gray-600">
                  Prueba con otro centro o quita el filtro activo.
                </Text>
                <Pressable
                  onPress={() => setSiteFilter(null)}
                  className="mt-4 rounded-xl border border-green-600 bg-white px-5 py-2.5"
                >
                  <Text className="font-bold text-green-700">
                    Ver todos los centros
                  </Text>
                </Pressable>
              </View>
            );
          }

          return (
            <View className="flex-1 items-center justify-center px-6 py-12">
              <View className="mb-3 h-14 w-14 items-center justify-center rounded-full bg-green-100">
                <Ionicons name="checkmark-done" size={28} color="#15803d" />
              </View>
              <Text className="text-center text-lg font-bold text-green-950">
                ¡Todo al día!
              </Text>
              <Text className="mt-1 text-center text-sm text-gray-600">
                No tienes intervenciones abiertas. Desliza hacia abajo para
                actualizar.
              </Text>
            </View>
          );
        }}
      />

      {toastMessage ? (
        <View className="absolute bottom-4 left-4 right-4 flex-row items-center rounded-xl bg-green-950 px-4 py-3">
          <Ionicons name="checkmark-circle" size={20} color="#4ade80" />
          <Text className="ml-2.5 flex-1 text-[13px] font-semibold text-white">
            {toastMessage}
          </Text>
        </View>
      ) : null}

      <InterventionBottomSheet
        visible={activeSheet === "site"}
        title="Filtrar por centro"
        options={siteOptions}
        selectedId={selectedSiteId}
        onSelect={(id) => {
          setSiteFilter(id);
          setActiveSheet(null);
        }}
        onClose={() => setActiveSheet(null)}
      />

      <InterventionBottomSheet
        visible={activeSheet === "sort"}
        title="Ordenar pendientes"
        options={sortSheetOptions}
        selectedId={sortOrder}
        onSelect={(val) => {
          if (val === "oldest" || val === "newest" || val === "site") {
            setSortOrder(val);
          }
          setActiveSheet(null);
        }}
        onClose={() => setActiveSheet(null)}
      />
    </SafeAreaView>
  );
}