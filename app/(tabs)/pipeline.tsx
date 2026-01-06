import { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { supabase } from "@/lib/supabase/client";
import { Person, ProspectStatus } from "@/types/database";

const PIPELINE_STAGES: { status: ProspectStatus; label: string; color: string }[] = [
  { status: "new", label: "New", color: "#94a3b8" },
  { status: "contacted", label: "Contacted", color: "#3b82f6" },
  { status: "follow_up_needed", label: "Follow Up", color: "#f59e0b" },
  { status: "meeting_scheduled", label: "Meeting", color: "#8b5cf6" },
  { status: "talked", label: "Talked", color: "#14b8a6" },
  { status: "asked", label: "Asked", color: "#6366f1" },
  { status: "decided_yes", label: "Yes!", color: "#22c55e" },
  { status: "decided_no", label: "No", color: "#ef4444" },
];

export default function PipelineScreen() {
  const router = useRouter();
  const [prospects, setProspects] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchProspects();
  }, []);

  const fetchProspects = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from("people")
        .select("*")
        .eq("person_type", "prospect")
        .is("archived_at", null)
        .neq("prospect_status", "dont_contact")
        .order("last_name");

      if (error) {
        console.error("Error fetching prospects:", error);
        return;
      }

      setProspects(data || []);
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const getProspectsForStage = (status: ProspectStatus) => {
    return prospects.filter((p) => p.prospect_status === status);
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView
        horizontal
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsHorizontalScrollIndicator={false}
      >
        {PIPELINE_STAGES.map((stage) => {
          const stageProspects = getProspectsForStage(stage.status);
          return (
            <View key={stage.status} style={styles.column}>
              <View style={[styles.columnHeader, { backgroundColor: stage.color }]}>
                <Text style={styles.columnTitle}>{stage.label}</Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countText}>{stageProspects.length}</Text>
                </View>
              </View>
              <ScrollView style={styles.columnContent}>
                {stageProspects.map((person) => (
                  <TouchableOpacity
                    key={person.id}
                    style={styles.personCard}
                    onPress={() => router.push(`/people/${person.id}`)}
                  >
                    <Text style={styles.personName}>
                      {person.first_name} {person.last_name || ""}
                    </Text>
                    {person.likelihood_rank && (
                      <View
                        style={[
                          styles.rankBadge,
                          person.likelihood_rank === "A" && styles.rankA,
                          person.likelihood_rank === "B" && styles.rankB,
                          person.likelihood_rank === "C" && styles.rankC,
                        ]}
                      >
                        <Text style={styles.rankText}>{person.likelihood_rank}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
                {stageProspects.length === 0 && (
                  <View style={styles.emptyColumn}>
                    <Text style={styles.emptyText}>Empty</Text>
                  </View>
                )}
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f1f5f9",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 12,
    gap: 12,
  },
  column: {
    width: 200,
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
    maxHeight: "100%",
  },
  columnHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
  },
  columnTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
  },
  countBadge: {
    backgroundColor: "rgba(255,255,255,0.3)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
  },
  columnContent: {
    padding: 8,
    maxHeight: 500,
  },
  personCard: {
    backgroundColor: "#f8fafc",
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  personName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1e293b",
    flex: 1,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  rankA: {
    backgroundColor: "#dcfce7",
  },
  rankB: {
    backgroundColor: "#fef3c7",
  },
  rankC: {
    backgroundColor: "#fee2e2",
  },
  rankText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  emptyColumn: {
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 13,
    color: "#94a3b8",
  },
});
