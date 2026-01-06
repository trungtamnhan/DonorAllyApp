import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Alert,
  Linking,
  Platform,
  Dimensions,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Search, X, Plus, ChevronRight, Users, List, Map as MapIcon, ArrowUpDown, Navigation, Locate } from "lucide-react-native";
import MapView, { Marker, Callout, PROVIDER_DEFAULT } from "react-native-maps";
import * as Location from "expo-location";
import { supabase } from "@/lib/supabase/client";
import { Person } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";
import PersonForm, { PersonFormRef } from "@/components/people/PersonForm";

type SortOption = "name_asc" | "name_desc" | "recent" | "last_contacted" | "status" | "distance";
type ViewMode = "list" | "map";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "name_asc", label: "Name (A-Z)" },
  { value: "name_desc", label: "Name (Z-A)" },
  { value: "recent", label: "Recently Added" },
  { value: "last_contacted", label: "Last Contacted" },
  { value: "status", label: "Status" },
  { value: "distance", label: "Nearest to Me" },
];

// Haversine formula to calculate distance between two coordinates
const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  const R = 3959; // Earth's radius in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

export default function PeopleScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const { colors, isDark } = useTheme();
  const [people, setPeople] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "prospects" | "supporters">("supporters");
  const [sortBy, setSortBy] = useState<SortOption>("name_asc");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const personFormRef = useRef<PersonFormRef>(null);
  const mapRef = useRef<MapView>(null);

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f8fafc" },
    searchContainer: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    searchInput: { color: colors.text },
    filterButton: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    filterButtonText: { color: colors.textSecondary },
    personCard: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    personName: { color: colors.text },
    personMeta: { color: colors.textSecondary },
    avatarPlaceholder: { backgroundColor: colors.avatarAccent },
    avatarText: { color: colors.avatarAccentText },
    emptyText: { color: colors.textSecondary },
    sortButton: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    viewToggle: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    calloutContainer: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
    },
    calloutText: { color: colors.text },
    calloutSubtext: { color: colors.textSecondary },
  }), [colors, isDark]);

  // Request location permission for map or distance sorting
  useEffect(() => {
    if (viewMode === "map" || sortBy === "distance") {
      (async () => {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const location = await Location.getCurrentPositionAsync({});
          const newLocation = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };
          setUserLocation(newLocation);

          // Animate to user location when map is opened
          if (viewMode === "map" && mapRef.current) {
            mapRef.current.animateToRegion({
              ...newLocation,
              latitudeDelta: 0.1,
              longitudeDelta: 0.1,
            }, 500);
          }
        } else if (sortBy === "distance") {
          Alert.alert(
            "Location Permission Needed",
            "Please enable location services to sort by distance"
          );
          setSortBy("name_asc");
        }
      })();
    }
  }, [viewMode, sortBy]);

  // Center map on user's current location
  const centerOnUserLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Denied", "Please enable location services to use this feature");
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const newLocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
      setUserLocation(newLocation);

      if (mapRef.current) {
        mapRef.current.animateToRegion({
          ...newLocation,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }, 500);
      }
    } catch (error) {
      Alert.alert("Error", "Could not get your location");
    }
  };

  // Handle type param from navigation (e.g., from Support page)
  useEffect(() => {
    if (params.type === "supporter") {
      setFilter("supporters");
    } else if (params.type === "prospect") {
      setFilter("prospects");
    }
  }, [params.type]);

  const fetchPeople = useCallback(async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      let query = supabase
        .from("people")
        .select("*")
        .is("archived_at", null);

      if (filter === "prospects") {
        query = query.eq("person_type", "prospect");
      } else if (filter === "supporters") {
        query = query.eq("person_type", "supporter");
      }
      // Note: when filter === "all", no person_type filter is applied,
      // which returns both prospects and supporters

      const { data, error } = await query.order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching people:", error);
        return;
      }

      // Debug: Log counts by person_type
      const prospects = (data || []).filter(p => p.person_type === "prospect");
      const supporters = (data || []).filter(p => p.person_type === "supporter");
      console.log(`[People] Filter: ${filter}, Total: ${data?.length || 0}, Prospects: ${prospects.length}, Supporters: ${supporters.length}`);

      setPeople(data || []);
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    fetchPeople();
  }, [fetchPeople]);

  const onRefresh = useCallback(() => {
    fetchPeople(true);
  }, [fetchPeople]);

  // Sort people based on selected option
  const sortPeople = (peopleList: Person[]): Person[] => {
    const sorted = [...peopleList];

    switch (sortBy) {
      case "name_asc":
        return sorted.sort((a, b) => {
          const nameA = `${a.last_name || ""} ${a.first_name}`.toLowerCase();
          const nameB = `${b.last_name || ""} ${b.first_name}`.toLowerCase();
          return nameA.localeCompare(nameB);
        });
      case "name_desc":
        return sorted.sort((a, b) => {
          const nameA = `${a.last_name || ""} ${a.first_name}`.toLowerCase();
          const nameB = `${b.last_name || ""} ${b.first_name}`.toLowerCase();
          return nameB.localeCompare(nameA);
        });
      case "recent":
        return sorted.sort((a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      case "last_contacted":
        return sorted.sort((a, b) => {
          const dateA = a.last_contact_at ? new Date(a.last_contact_at).getTime() : 0;
          const dateB = b.last_contact_at ? new Date(b.last_contact_at).getTime() : 0;
          return dateB - dateA;
        });
      case "status":
        return sorted.sort((a, b) => {
          const statusA = a.person_type === "prospect" ? a.prospect_status : a.supporter_status;
          const statusB = b.person_type === "prospect" ? b.prospect_status : b.supporter_status;
          return (statusA || "").localeCompare(statusB || "");
        });
      case "distance":
        // Sort by distance from user's location (nearest first)
        // People without coordinates go to the end
        if (!userLocation) {
          Alert.alert(
            "Location Required",
            "Please enable location services to sort by distance"
          );
          setSortBy("name_asc");
          return sorted;
        }
        return sorted.sort((a, b) => {
          const hasLocationA = a.latitude && a.longitude;
          const hasLocationB = b.latitude && b.longitude;

          if (!hasLocationA && !hasLocationB) return 0;
          if (!hasLocationA) return 1;
          if (!hasLocationB) return -1;

          const distA = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            a.latitude!,
            a.longitude!
          );
          const distB = calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            b.latitude!,
            b.longitude!
          );
          return distA - distB;
        });
      default:
        return sorted;
    }
  };

  const filteredPeople = sortPeople(
    people.filter((person) => {
      if (!searchQuery.trim()) return true;
      const query = searchQuery.toLowerCase();
      const fullName = `${person.first_name} ${person.last_name || ""}`.toLowerCase();
      return (
        fullName.includes(query) ||
        person.email?.toLowerCase().includes(query) ||
        person.phone?.includes(query)
      );
    })
  );

  // Get people with valid coordinates for map
  const peopleWithLocation = filteredPeople.filter(
    (p) => p.latitude && p.longitude
  );

  const getStatusColor = (person: Person) => {
    if (person.person_type === "prospect") {
      switch (person.prospect_status) {
        case "new": return "#94a3b8";
        case "contacted": return "#3b82f6";
        case "follow_up_needed": return "#f97316";
        case "meeting_scheduled": return "#8b5cf6";
        case "talked": return "#14b8a6";
        case "asked": return "#6366f1";
        case "decided_yes": return "#22c55e";
        case "decided_no": return "#ef4444";
        default: return "#64748b";
      }
    }
    switch (person.supporter_status) {
      case "active": return "#22c55e";
      case "late":
      case "at_risk": return "#f97316";
      case "cancelled":
      case "inactive": return "#ef4444";
      default: return "#22c55e";
    }
  };

  const getStatusLabel = (person: Person) => {
    if (person.person_type === "prospect") {
      return person.prospect_status?.replace(/_/g, " ") || "";
    }
    return person.supporter_status?.replace(/_/g, " ") || "";
  };

  const showSortOptions = () => {
    Alert.alert(
      "Sort By",
      undefined,
      [
        ...SORT_OPTIONS.map((option) => ({
          text: `${option.label}${sortBy === option.value ? " ✓" : ""}`,
          onPress: () => setSortBy(option.value),
        })),
        { text: "Cancel", style: "cancel" },
      ]
    );
  };

  const openMapsNavigation = (person: Person) => {
    if (!person.latitude || !person.longitude) {
      Alert.alert("No Location", "This person doesn't have a saved address");
      return;
    }

    const label = `${person.first_name} ${person.last_name || ""}`;
    const lat = person.latitude;
    const lng = person.longitude;

    const scheme = Platform.select({
      ios: "maps:",
      android: "geo:",
    });

    const url = Platform.select({
      ios: `${scheme}?q=${label}&ll=${lat},${lng}`,
      android: `${scheme}${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`,
    });

    if (url) {
      Linking.openURL(url);
    }
  };

  const getInitialRegion = () => {
    // Always prioritize user's current location first
    if (userLocation) {
      return {
        ...userLocation,
        latitudeDelta: 0.1,
        longitudeDelta: 0.1,
      };
    }
    // Fallback to people's locations if we don't have user location yet
    if (peopleWithLocation.length > 0) {
      const avgLat = peopleWithLocation.reduce((sum, p) => sum + (p.latitude || 0), 0) / peopleWithLocation.length;
      const avgLng = peopleWithLocation.reduce((sum, p) => sum + (p.longitude || 0), 0) / peopleWithLocation.length;
      return {
        latitude: avgLat,
        longitude: avgLng,
        latitudeDelta: 0.5,
        longitudeDelta: 0.5,
      };
    }
    // Default to US center
    return {
      latitude: 39.8283,
      longitude: -98.5795,
      latitudeDelta: 30,
      longitudeDelta: 30,
    };
  };

  const renderPerson = ({ item }: { item: Person }) => (
    <TouchableOpacity
      style={[styles.personCard, themedStyles.personCard]}
      onPress={() => router.push(`/(tabs)/people/${item.id}`)}
      activeOpacity={0.7}
    >
      <View style={styles.personInfo}>
        {item.profile_image_url ? (
          <Image
            source={{ uri: item.profile_image_url }}
            style={styles.avatarImage}
          />
        ) : (
          <View style={[styles.avatarContainer, themedStyles.avatarPlaceholder]}>
            <Text style={[styles.avatarText, themedStyles.avatarText]}>
              {item.first_name[0]}
              {item.last_name?.[0] || ""}
            </Text>
          </View>
        )}
        <View style={styles.personDetails}>
          <Text style={[styles.personName, themedStyles.personName]}>
            {item.first_name} {item.last_name || ""}
          </Text>
          <Text style={[styles.personMeta, themedStyles.personMeta]} numberOfLines={1}>
            {item.email || item.phone || "No contact info"}
          </Text>
        </View>
      </View>
      <View style={styles.personRight}>
        <View
          style={[styles.statusBadge, { backgroundColor: `${getStatusColor(item)}20` }]}
        >
          <Text style={[styles.statusText, { color: getStatusColor(item) }]}>
            {getStatusLabel(item)}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textTertiary} strokeWidth={2} />
      </View>
    </TouchableOpacity>
  );

  const renderMapView = () => (
    <View style={styles.mapContainer}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={getInitialRegion()}
        showsUserLocation
        showsMyLocationButton
      >
        {peopleWithLocation.map((person) => (
          <Marker
            key={person.id}
            coordinate={{
              latitude: person.latitude!,
              longitude: person.longitude!,
            }}
            pinColor={getStatusColor(person)}
          >
            <Callout
              onPress={() => router.push(`/(tabs)/people/${person.id}`)}
              style={styles.calloutWrapper}
            >
              <View style={[styles.calloutContainer, themedStyles.calloutContainer]}>
                <Text style={[styles.calloutName, themedStyles.calloutText]}>
                  {person.first_name} {person.last_name || ""}
                </Text>
                <Text style={[styles.calloutStatus, { color: getStatusColor(person) }]}>
                  {getStatusLabel(person)}
                </Text>
                {person.address && (
                  <Text style={[styles.calloutAddress, themedStyles.calloutSubtext]} numberOfLines={2}>
                    {person.address}
                  </Text>
                )}
                <View style={styles.calloutActions}>
                  <TouchableOpacity
                    style={styles.calloutButton}
                    onPress={() => router.push(`/(tabs)/people/${person.id}`)}
                  >
                    <Text style={styles.calloutButtonText}>View Profile</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.calloutButton, styles.calloutButtonNav]}
                    onPress={() => openMapsNavigation(person)}
                  >
                    <Navigation size={14} color="#fff" />
                    <Text style={styles.calloutButtonTextNav}>Navigate</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>

      {/* My Location Button */}
      <TouchableOpacity
        style={[styles.myLocationButton, { backgroundColor: isDark ? "#1c1c1e" : "#fff" }]}
        onPress={centerOnUserLocation}
        activeOpacity={0.8}
      >
        <Locate size={22} color={colors.tint} strokeWidth={2} />
      </TouchableOpacity>

      {peopleWithLocation.length === 0 && (
        <View style={styles.mapEmptyOverlay}>
          <View style={[styles.mapEmptyCard, themedStyles.personCard]}>
            <MapIcon size={32} color={colors.textTertiary} />
            <Text style={[styles.mapEmptyText, themedStyles.personName]}>
              No locations to show
            </Text>
            <Text style={[styles.mapEmptySubtext, themedStyles.personMeta]}>
              Add addresses to people to see them on the map
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, themedStyles.container]}>
      {/* Search Bar */}
      <View style={styles.searchRow}>
        <View style={[styles.searchContainer, themedStyles.searchContainer]}>
          <Search size={18} color={colors.textSecondary} strokeWidth={2} />
          <TextInput
            style={[styles.searchInput, themedStyles.searchInput]}
            placeholder="Search people..."
            placeholderTextColor={colors.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={18} color={colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => personFormRef.current?.open()}
        >
          <Plus size={22} color="#fff" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      {/* Filter Pills + Sort + View Toggle */}
      <View style={styles.controlsRow}>
        <View style={styles.filterRow}>
          {(["all", "prospects", "supporters"] as const).map((f) => {
            const isActive = filter === f;
            return (
              <TouchableOpacity
                key={f}
                style={[
                  styles.filterButton,
                  themedStyles.filterButton,
                  isActive && styles.filterButtonActive,
                ]}
                onPress={() => setFilter(f)}
              >
                <Text
                  style={[
                    styles.filterButtonText,
                    themedStyles.filterButtonText,
                    isActive && styles.filterButtonTextActive,
                  ]}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.rightControls}>
          {/* Sort Button */}
          <TouchableOpacity
            style={[styles.iconButton, themedStyles.sortButton]}
            onPress={showSortOptions}
          >
            <ArrowUpDown size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          {/* View Toggle */}
          <View style={[styles.viewToggle, themedStyles.viewToggle]}>
            <TouchableOpacity
              style={[styles.viewToggleButton, viewMode === "list" && styles.viewToggleButtonActive]}
              onPress={() => setViewMode("list")}
            >
              <List size={18} color={viewMode === "list" ? "#fff" : colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.viewToggleButton, viewMode === "map" && styles.viewToggleButtonActive]}
              onPress={() => setViewMode("map")}
            >
              <MapIcon size={18} color={viewMode === "map" ? "#fff" : colors.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.tint} />
        </View>
      ) : viewMode === "list" ? (
        <FlatList
          data={filteredPeople}
          renderItem={renderPerson}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Users size={48} color={colors.textTertiary} strokeWidth={1.5} />
              <Text style={[styles.emptyText, themedStyles.emptyText]}>
                {searchQuery ? "No people found" : "No people yet"}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.textTertiary }]}>
                {searchQuery ? "Try a different search" : "Add someone to get started"}
              </Text>
            </View>
          }
        />
      ) : (
        renderMapView()
      )}

      {/* Add Person Form */}
      <PersonForm
        ref={personFormRef}
        onSuccess={(newPerson) => {
          setPeople((prev) => [newPerson, ...prev]);
          router.push(`/(tabs)/people/${newPerson.id}`);
        }}
      />
    </View>
  );
}

const { width, height } = Dimensions.get("window");

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000", // Default dark, overridden by themedStyles
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 12,
  },
  searchContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#3b82f6",
    justifyContent: "center",
    alignItems: "center",
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  filterRow: {
    flexDirection: "row",
    flex: 1,
    gap: 6,
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  filterButtonActive: {
    backgroundColor: "#3b82f6",
    borderColor: "#3b82f6",
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: "500",
  },
  filterButtonTextActive: {
    color: "#fff",
  },
  rightControls: {
    flexDirection: "row",
    flexShrink: 0,
    gap: 10,
    marginLeft: 12,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  viewToggle: {
    flexDirection: "row",
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },
  viewToggleButton: {
    width: 36,
    height: 34,
    justifyContent: "center",
    alignItems: "center",
  },
  viewToggleButtonActive: {
    backgroundColor: "#3b82f6",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  personCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  personInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "600",
  },
  personDetails: {
    marginLeft: 12,
    flex: 1,
  },
  personName: {
    fontSize: 16,
    fontWeight: "600",
  },
  personMeta: {
    fontSize: 14,
    marginTop: 2,
  },
  personRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  emptyState: {
    padding: 40,
    alignItems: "center",
    gap: 8,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: "600",
    marginTop: 8,
  },
  emptySubtext: {
    fontSize: 14,
  },
  // Map styles
  mapContainer: {
    flex: 1,
    position: "relative",
  },
  map: {
    flex: 1,
  },
  calloutWrapper: {
    width: 220,
  },
  calloutContainer: {
    padding: 12,
    borderRadius: 12,
  },
  calloutName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  calloutStatus: {
    fontSize: 12,
    fontWeight: "500",
    textTransform: "capitalize",
    marginBottom: 4,
  },
  calloutAddress: {
    fontSize: 13,
    marginBottom: 10,
  },
  calloutActions: {
    flexDirection: "row",
    gap: 8,
  },
  calloutButton: {
    flex: 1,
    backgroundColor: "#e5e5ea",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  calloutButtonNav: {
    backgroundColor: "#3b82f6",
    flexDirection: "row",
    gap: 4,
  },
  calloutButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#000",
  },
  calloutButtonTextNav: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
  },
  mapEmptyOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  mapEmptyCard: {
    padding: 24,
    borderRadius: 16,
    alignItems: "center",
    gap: 8,
    marginHorizontal: 40,
  },
  mapEmptyText: {
    fontSize: 17,
    fontWeight: "600",
    marginTop: 4,
  },
  mapEmptySubtext: {
    fontSize: 14,
    textAlign: "center",
  },
  myLocationButton: {
    position: "absolute",
    bottom: 24,
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
});
