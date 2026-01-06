import { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
  Image,
  Modal,
  Pressable,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import {
  Phone,
  MessageSquare,
  Mail,
  Plus,
  Pencil,
  MapPin,
  Clock,
  ChevronDown,
  Check,
  ChevronLeft,
  Calendar,
  DollarSign,
  User,
  ClipboardList,
  Send,
  Link,
  Copy,
} from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import { supabase } from "@/lib/supabase/client";
import { Person, Interaction, Transaction, ProspectStatus, SupporterStatus } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";
import InteractionForm, { InteractionFormRef } from "@/components/interactions/InteractionForm";
import PersonForm, { PersonFormRef } from "@/components/people/PersonForm";
import { getSurveyLink, sendSurveyViaSms, getSurveyStatus } from "@/lib/api/survey";
import type { SurveyStatus } from "@/types/survey";

const PROSPECT_STATUSES: { value: ProspectStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up_needed", label: "Follow Up Needed" },
  { value: "meeting_scheduled", label: "Meeting Scheduled" },
  { value: "talked", label: "Talked" },
  { value: "asked", label: "Asked" },
  { value: "decided_yes", label: "Decided Yes" },
  { value: "decided_no", label: "Decided No" },
];

const SUPPORTER_STATUSES: { value: SupporterStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "late", label: "Late" },
  { value: "at_risk", label: "At Risk" },
  { value: "cancelled", label: "Cancelled" },
  { value: "one_time_only", label: "One-Time" },
  { value: "inactive", label: "Inactive" },
];

export default function PersonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { colors, isDark } = useTheme();
  const [person, setPerson] = useState<Person | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showStatusSheet, setShowStatusSheet] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [showSurveySheet, setShowSurveySheet] = useState(false);
  const [surveyStatus, setSurveyStatus] = useState<SurveyStatus | null>(null);
  const [surveyUrl, setSurveyUrl] = useState<string | null>(null);
  const [surveyTokenId, setSurveyTokenId] = useState<string | null>(null);
  const [isLoadingSurvey, setIsLoadingSurvey] = useState(false);
  const [isSendingSurvey, setIsSendingSurvey] = useState(false);
  const interactionFormRef = useRef<InteractionFormRef>(null);
  const personFormRef = useRef<PersonFormRef>(null);

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f8fafc" },
    header: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderBottomColor: isDark ? "#38383a" : "#e2e8f0",
    },
    name: { color: colors.text },
    quickActions: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    actionText: { color: colors.tint },
    sectionTitle: { color: colors.text },
    card: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    cardText: { color: colors.text },
    cardSubtext: { color: colors.textSecondary },
    avatarPlaceholder: { backgroundColor: colors.avatarAccent },
    avatarText: { color: colors.avatarAccentText },
    sheetContainer: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    sheetTitle: { color: colors.text },
    statusOption: { backgroundColor: isDark ? "#2c2c2e" : "#f8fafc" },
    statusOptionText: { color: colors.text },
  }), [colors, isDark]);

  // Set up custom header with back button
  useEffect(() => {
    navigation.setOptions({
      headerShown: true,
      headerTransparent: false,
      headerStyle: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
      headerTintColor: colors.tint,
      headerTitle: "",
      headerLeft: () => (
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerBackButton}
        >
          <ChevronLeft size={28} color={colors.tint} strokeWidth={2} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, colors, isDark, router]);

  useEffect(() => {
    if (id) {
      fetchPerson();
      fetchInteractions();
      fetchTransactions();
    }
  }, [id]);

  const fetchPerson = async () => {
    const { data, error } = await supabase
      .from("people")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      console.error("Error fetching person:", error);
      return;
    }

    setPerson(data);
    setIsLoading(false);
  };

  const fetchInteractions = async () => {
    const { data, error } = await supabase
      .from("interactions")
      .select("*")
      .eq("person_id", id)
      .order("occurred_at", { ascending: false })
      .limit(20);

    if (error) {
      console.error("Error fetching interactions:", error);
      return;
    }

    setInteractions(data || []);
  };

  const fetchTransactions = async () => {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("person_id", id)
      .order("transaction_date", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Error fetching transactions:", error);
      return;
    }

    setTransactions(data || []);
  };

  const formatCurrency = (cents: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(cents / 100);
  };

  const getTotalDonations = () => {
    return transactions.reduce((sum, t) => sum + t.gross_amount_cents, 0);
  };

  const handleCall = () => {
    if (person?.phone) {
      Linking.openURL(`tel:${person.phone}`);
    } else {
      Alert.alert("No Phone", "This person doesn't have a phone number");
    }
  };

  const handleText = () => {
    if (!person?.phone) {
      Alert.alert("No Phone", "This person doesn't have a phone number");
      return;
    }

    Alert.alert(
      "Send Message",
      `How would you like to message ${person.first_name}?`,
      [
        {
          text: "Message in App",
          onPress: () => router.push(`/(tabs)/messages/${id}`),
        },
        {
          text: "Open Device SMS",
          onPress: () => Linking.openURL(`sms:${person.phone}`),
        },
        {
          text: "Cancel",
          style: "cancel",
        },
      ]
    );
  };

  const handleEmail = () => {
    if (person?.email) {
      Linking.openURL(`mailto:${person.email}`);
    } else {
      Alert.alert("No Email", "This person doesn't have an email address");
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString();
  };

  const handleOpenSurvey = async () => {
    if (!person?.phone) {
      Alert.alert("No Phone", "This person doesn't have a phone number to send the survey to.");
      return;
    }

    setShowSurveySheet(true);
    setIsLoadingSurvey(true);

    try {
      // Fetch survey status
      const status = await getSurveyStatus(id!);
      setSurveyStatus(status);

      // Get or create survey link
      const result = await getSurveyLink(id!);
      if (result.success && result.url) {
        setSurveyUrl(result.url);
        setSurveyTokenId(result.tokenId || null);
      } else {
        Alert.alert("Error", result.error || "Failed to get survey link");
        setShowSurveySheet(false);
      }
    } catch (error) {
      console.error("Error loading survey:", error);
      Alert.alert("Error", "Failed to load survey information");
      setShowSurveySheet(false);
    } finally {
      setIsLoadingSurvey(false);
    }
  };

  const handleSendSurvey = async () => {
    if (!surveyTokenId) {
      Alert.alert("Error", "No survey link available");
      return;
    }

    setIsSendingSurvey(true);
    try {
      const result = await sendSurveyViaSms(id!, surveyTokenId);
      if (result.success) {
        Alert.alert(
          "Survey Sent",
          `Survey link sent to ${person?.first_name} via SMS.`,
          [{ text: "OK", onPress: () => setShowSurveySheet(false) }]
        );
        // Refresh survey status
        const status = await getSurveyStatus(id!);
        setSurveyStatus(status);
      } else {
        Alert.alert("Error", result.error || "Failed to send survey");
      }
    } catch (error) {
      console.error("Error sending survey:", error);
      Alert.alert("Error", "Failed to send survey");
    } finally {
      setIsSendingSurvey(false);
    }
  };

  const handleCopySurveyLink = async () => {
    if (surveyUrl) {
      await Clipboard.setStringAsync(surveyUrl);
      Alert.alert("Copied", "Survey link copied to clipboard");
    }
  };

  const getStatusLabel = (person: Person) => {
    if (person.person_type === "prospect") {
      return person.prospect_status?.replace(/_/g, " ") || "Unknown";
    }
    return person.supporter_status?.replace(/_/g, " ") || "Unknown";
  };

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

  const getCurrentStatus = () => {
    if (!person) return null;
    return person.person_type === "prospect"
      ? person.prospect_status
      : person.supporter_status;
  };

  const handleStatusChange = async (newStatus: ProspectStatus | SupporterStatus) => {
    if (!person) return;

    setIsUpdatingStatus(true);
    try {
      const updateField = person.person_type === "prospect"
        ? "prospect_status"
        : "supporter_status";

      const { error } = await supabase
        .from("people")
        .update({ [updateField]: newStatus })
        .eq("id", person.id);

      if (error) throw error;

      setPerson({
        ...person,
        [updateField]: newStatus,
      });
      setShowStatusSheet(false);
    } catch (error) {
      console.error("Error updating status:", error);
      Alert.alert("Error", "Failed to update status");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, themedStyles.container]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  if (!person) {
    return (
      <View style={[styles.errorContainer, themedStyles.container]}>
        <User size={48} color={colors.textTertiary} strokeWidth={1.5} />
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>Person not found</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, themedStyles.container]}>
      <ScrollView style={styles.scrollView}>
        {/* Header */}
        <View style={[styles.header, themedStyles.header]}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => personFormRef.current?.open(person)}
          >
            <Pencil size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
          {person.profile_image_url ? (
            <Image
              source={{ uri: person.profile_image_url }}
              style={styles.avatarLargeImage}
            />
          ) : (
            <View style={[styles.avatarLarge, themedStyles.avatarPlaceholder]}>
              <Text style={[styles.avatarLargeText, themedStyles.avatarText]}>
                {person.first_name[0]}
                {person.last_name?.[0] || ""}
              </Text>
            </View>
          )}
          <Text style={[styles.name, themedStyles.name]}>
            {person.first_name} {person.last_name || ""}
          </Text>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: `${colors.tint}20` }]}>
              <Text style={[styles.badgeText, { color: colors.tint }]}>
                {person.person_type}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.badge, { backgroundColor: `${getStatusColor(person)}20` }]}
              onPress={() => setShowStatusSheet(true)}
            >
              <Text style={[styles.badgeText, { color: getStatusColor(person) }]}>
                {getStatusLabel(person)}
              </Text>
              <ChevronDown size={12} color={getStatusColor(person)} strokeWidth={2} style={{ marginLeft: 2 }} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={[styles.quickActions, themedStyles.quickActions]}>
          <TouchableOpacity style={styles.actionButton} onPress={handleCall}>
            <View style={[styles.actionIconContainer, { backgroundColor: `${colors.tint}15` }]}>
              <Phone size={22} color={colors.tint} strokeWidth={2} />
            </View>
            <Text style={[styles.actionText, themedStyles.actionText]}>Call</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={handleText}>
            <View style={[styles.actionIconContainer, { backgroundColor: `${colors.tint}15` }]}>
              <MessageSquare size={22} color={colors.tint} strokeWidth={2} />
            </View>
            <Text style={[styles.actionText, themedStyles.actionText]}>Message</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={handleEmail}>
            <View style={[styles.actionIconContainer, { backgroundColor: `${colors.tint}15` }]}>
              <Mail size={22} color={colors.tint} strokeWidth={2} />
            </View>
            <Text style={[styles.actionText, themedStyles.actionText]}>Email</Text>
          </TouchableOpacity>
          {person.person_type === "supporter" && (
            <TouchableOpacity style={styles.actionButton} onPress={handleOpenSurvey}>
              <View style={[styles.actionIconContainer, { backgroundColor: "#8b5cf615" }]}>
                <ClipboardList size={22} color="#8b5cf6" strokeWidth={2} />
              </View>
              <Text style={[styles.actionText, { color: "#8b5cf6" }]}>Survey</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => interactionFormRef.current?.open()}
          >
            <View style={[styles.actionIconContainer, { backgroundColor: `${colors.tint}15` }]}>
              <Plus size={22} color={colors.tint} strokeWidth={2} />
            </View>
            <Text style={[styles.actionText, themedStyles.actionText]}>Log</Text>
          </TouchableOpacity>
        </View>

        {/* Contact Info */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>Contact Info</Text>
          <View style={[styles.infoCard, themedStyles.card]}>
            {person.email && (
              <View style={styles.infoRow}>
                <Mail size={16} color={colors.textSecondary} strokeWidth={2} />
                <Text style={[styles.infoText, themedStyles.cardText]}>{person.email}</Text>
              </View>
            )}
            {person.phone && (
              <View style={styles.infoRow}>
                <Phone size={16} color={colors.textSecondary} strokeWidth={2} />
                <Text style={[styles.infoText, themedStyles.cardText]}>{person.phone}</Text>
              </View>
            )}
            {person.city && (
              <View style={styles.infoRow}>
                <MapPin size={16} color={colors.textSecondary} strokeWidth={2} />
                <Text style={[styles.infoText, themedStyles.cardText]}>
                  {person.city}
                  {person.state ? `, ${person.state}` : ""}
                </Text>
              </View>
            )}
            <View style={styles.infoRow}>
              <Clock size={16} color={colors.textSecondary} strokeWidth={2} />
              <Text style={[styles.infoText, themedStyles.cardSubtext]}>
                Last contact: {formatDate(person.last_contact_at)}
              </Text>
            </View>
          </View>
        </View>

        {/* Notes */}
        {person.notes && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>Notes</Text>
            <View style={[styles.infoCard, themedStyles.card]}>
              <Text style={[styles.notesText, themedStyles.cardText]}>{person.notes}</Text>
            </View>
          </View>
        )}

        {/* Donation History - Only show for supporters with transactions */}
        {person.person_type === "supporter" && transactions.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>Donation History</Text>

            {/* Summary Card */}
            <View style={[styles.donationSummaryCard, themedStyles.card]}>
              <View style={styles.donationSummaryItem}>
                <Text style={[styles.donationSummaryLabel, themedStyles.cardSubtext]}>Total Given</Text>
                <Text style={styles.donationSummaryValue}>
                  {formatCurrency(getTotalDonations())}
                </Text>
              </View>
              <View style={[styles.donationSummaryDivider, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]} />
              <View style={styles.donationSummaryItem}>
                <Text style={[styles.donationSummaryLabel, themedStyles.cardSubtext]}>Gifts</Text>
                <Text style={[styles.donationSummaryValue, { color: colors.tint }]}>
                  {transactions.length}
                </Text>
              </View>
            </View>

            {/* Transaction List */}
            {transactions.slice(0, 10).map((transaction) => (
              <View key={transaction.id} style={[styles.transactionCard, themedStyles.card]}>
                <View style={styles.transactionMain}>
                  <View style={styles.transactionInfo}>
                    <Text style={[styles.transactionAmount, themedStyles.cardText]}>
                      {formatCurrency(transaction.gross_amount_cents)}
                    </Text>
                    <Text style={[styles.transactionDate, themedStyles.cardSubtext]}>
                      {new Date(transaction.transaction_date).toLocaleDateString([], {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </Text>
                  </View>
                  <View style={styles.transactionMeta}>
                    {transaction.frequency && (
                      <View style={styles.frequencyBadge}>
                        <Text style={styles.frequencyBadgeText}>
                          {transaction.frequency.replace("_", " ")}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            ))}

            {transactions.length > 10 && (
              <Text style={[styles.moreTransactions, themedStyles.cardSubtext]}>
                + {transactions.length - 10} more transactions
              </Text>
            )}
          </View>
        )}

        {/* Recent Interactions */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>Recent Interactions</Text>
          {interactions.length === 0 ? (
            <View style={[styles.emptyState, themedStyles.card]}>
              <Calendar size={32} color={colors.textTertiary} strokeWidth={1.5} />
              <Text style={[styles.emptyText, themedStyles.cardSubtext]}>No interactions yet</Text>
            </View>
          ) : (
            interactions.slice(0, 5).map((interaction) => (
              <View key={interaction.id} style={[styles.interactionCard, themedStyles.card]}>
                <View style={styles.interactionHeader}>
                  <Text style={[styles.interactionType, { color: colors.tint }]}>
                    {interaction.interaction_type}
                  </Text>
                  <Text style={[styles.interactionDate, themedStyles.cardSubtext]}>
                    {formatDate(interaction.occurred_at)}
                  </Text>
                </View>
                {interaction.content && (
                  <Text style={[styles.interactionContent, themedStyles.cardSubtext]} numberOfLines={2}>
                    {interaction.content}
                  </Text>
                )}
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Log Interaction Bottom Sheet */}
      <InteractionForm
        ref={interactionFormRef}
        personId={id!}
        personName={`${person.first_name} ${person.last_name || ""}`.trim()}
        onSuccess={() => {
          fetchPerson();
          fetchInteractions();
        }}
      />

      {/* Edit Person Form */}
      <PersonForm
        ref={personFormRef}
        onSuccess={(updatedPerson) => {
          setPerson(updatedPerson);
        }}
      />

      {/* Status Change Action Sheet */}
      <Modal
        visible={showStatusSheet}
        animationType="slide"
        transparent
        onRequestClose={() => setShowStatusSheet(false)}
      >
        <Pressable
          style={styles.sheetOverlay}
          onPress={() => setShowStatusSheet(false)}
        >
          <View style={[styles.sheetContainer, themedStyles.sheetContainer]}>
            <View style={[styles.sheetHandle, { backgroundColor: isDark ? "#48484a" : "#e2e8f0" }]} />
            <Text style={[styles.sheetTitle, themedStyles.sheetTitle]}>Change Status</Text>

            {(person?.person_type === "prospect"
              ? PROSPECT_STATUSES
              : SUPPORTER_STATUSES
            ).map((status) => (
              <TouchableOpacity
                key={status.value}
                style={[
                  styles.statusOption,
                  themedStyles.statusOption,
                  getCurrentStatus() === status.value && [styles.statusOptionActive, { borderColor: colors.tint }],
                ]}
                onPress={() => handleStatusChange(status.value)}
                disabled={isUpdatingStatus}
              >
                <Text
                  style={[
                    styles.statusOptionText,
                    themedStyles.statusOptionText,
                    getCurrentStatus() === status.value && { fontWeight: "600", color: colors.tint },
                  ]}
                >
                  {status.label}
                </Text>
                {getCurrentStatus() === status.value && (
                  <Check size={18} color={colors.tint} strokeWidth={2.5} />
                )}
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={[styles.sheetCancel, { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" }]}
              onPress={() => setShowStatusSheet(false)}
            >
              <Text style={[styles.sheetCancelText, themedStyles.cardSubtext]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      {/* Survey Action Sheet */}
      <Modal
        visible={showSurveySheet}
        animationType="slide"
        transparent
        onRequestClose={() => setShowSurveySheet(false)}
      >
        <Pressable
          style={styles.sheetOverlay}
          onPress={() => setShowSurveySheet(false)}
        >
          <Pressable style={[styles.sheetContainer, themedStyles.sheetContainer]} onPress={(e) => e.stopPropagation()}>
            <View style={[styles.sheetHandle, { backgroundColor: isDark ? "#48484a" : "#e2e8f0" }]} />
            <Text style={[styles.sheetTitle, themedStyles.sheetTitle]}>Supporter Info Survey</Text>

            {isLoadingSurvey ? (
              <View style={styles.surveyLoading}>
                <ActivityIndicator size="large" color={colors.tint} />
                <Text style={[styles.surveyLoadingText, themedStyles.cardSubtext]}>
                  Loading survey...
                </Text>
              </View>
            ) : (
              <>
                {/* Survey Status Info */}
                <View style={[styles.surveyStatusCard, { backgroundColor: isDark ? "#2c2c2e" : "#f8fafc" }]}>
                  <View style={styles.surveyStatusRow}>
                    <Text style={[styles.surveyStatusLabel, themedStyles.cardSubtext]}>Last Completed</Text>
                    <Text style={[styles.surveyStatusValue, themedStyles.cardText]}>
                      {surveyStatus?.lastSurveyAt
                        ? formatDate(surveyStatus.lastSurveyAt)
                        : "Never"}
                    </Text>
                  </View>
                  <View style={styles.surveyStatusRow}>
                    <Text style={[styles.surveyStatusLabel, themedStyles.cardSubtext]}>Last Sent</Text>
                    <Text style={[styles.surveyStatusValue, themedStyles.cardText]}>
                      {surveyStatus?.lastSentAt
                        ? formatDate(surveyStatus.lastSentAt)
                        : "Never"}
                    </Text>
                  </View>
                </View>

                {/* Survey Link Display */}
                {surveyUrl && (
                  <TouchableOpacity
                    style={[styles.surveyLinkCard, { backgroundColor: isDark ? "#2c2c2e" : "#f0f9ff" }]}
                    onPress={handleCopySurveyLink}
                    activeOpacity={0.7}
                  >
                    <Link size={18} color="#0ea5e9" strokeWidth={2} />
                    <Text style={styles.surveyLinkText} numberOfLines={1}>
                      {surveyUrl}
                    </Text>
                    <Copy size={16} color="#0ea5e9" strokeWidth={2} />
                  </TouchableOpacity>
                )}

                {/* Send via SMS Button */}
                <TouchableOpacity
                  style={[styles.surveySendButton, isSendingSurvey && styles.surveySendButtonDisabled]}
                  onPress={handleSendSurvey}
                  disabled={isSendingSurvey}
                >
                  {isSendingSurvey ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Send size={18} color="#fff" strokeWidth={2} />
                      <Text style={styles.surveySendButtonText}>Send Survey via SMS</Text>
                    </>
                  )}
                </TouchableOpacity>

                <Text style={[styles.surveyHelpText, themedStyles.cardSubtext]}>
                  This will send a personalized survey link to {person?.first_name} via SMS.
                  Their responses will automatically update their profile.
                </Text>

                <TouchableOpacity
                  style={[styles.sheetCancel, { backgroundColor: isDark ? "#2c2c2e" : "#f1f5f9" }]}
                  onPress={() => setShowSurveySheet(false)}
                >
                  <Text style={[styles.sheetCancelText, themedStyles.cardSubtext]}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  errorText: {
    fontSize: 16,
  },
  scrollView: {
    flex: 1,
  },
  headerBackButton: {
    marginLeft: 8,
  },
  header: {
    alignItems: "center",
    padding: 24,
    paddingTop: 8,
    borderBottomWidth: 1,
    position: "relative",
  },
  editButton: {
    position: "absolute",
    top: 8,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(128, 128, 128, 0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  avatarLargeImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  avatarLargeText: {
    fontSize: 28,
    fontWeight: "600",
  },
  name: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 8,
  },
  badges: {
    flexDirection: "row",
    gap: 8,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  quickActions: {
    flexDirection: "row",
    justifyContent: "space-around",
    padding: 16,
    marginBottom: 16,
  },
  actionButton: {
    alignItems: "center",
    gap: 6,
  },
  actionIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  actionText: {
    fontSize: 12,
    fontWeight: "500",
  },
  section: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "600",
    marginBottom: 10,
  },
  infoCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 14,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoText: {
    fontSize: 15,
  },
  notesText: {
    fontSize: 15,
    lineHeight: 22,
  },
  emptyState: {
    padding: 32,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
  },
  interactionCard: {
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  interactionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  interactionType: {
    fontSize: 14,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  interactionDate: {
    fontSize: 13,
  },
  interactionContent: {
    fontSize: 14,
    lineHeight: 20,
  },
  // Donation History styles
  donationSummaryCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  donationSummaryItem: {
    flex: 1,
    alignItems: "center",
  },
  donationSummaryLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  donationSummaryValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#22c55e",
  },
  donationSummaryDivider: {
    width: 1,
    height: 40,
  },
  transactionCard: {
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  transactionMain: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  transactionInfo: {
    flex: 1,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: "600",
  },
  transactionDate: {
    fontSize: 13,
    marginTop: 2,
  },
  transactionMeta: {
    alignItems: "flex-end",
    gap: 4,
  },
  frequencyBadge: {
    backgroundColor: "#dbeafe",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  frequencyBadgeText: {
    fontSize: 11,
    color: "#3b82f6",
    fontWeight: "600",
    textTransform: "capitalize",
  },
  moreTransactions: {
    textAlign: "center",
    fontSize: 14,
    marginTop: 4,
  },
  // Status Action Sheet styles
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheetContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 40,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 16,
  },
  statusOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  statusOptionActive: {
    borderWidth: 2,
  },
  statusOptionText: {
    fontSize: 16,
  },
  sheetCancel: {
    marginTop: 8,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  sheetCancelText: {
    fontSize: 16,
    fontWeight: "500",
  },
  // Survey Sheet styles
  surveyLoading: {
    paddingVertical: 40,
    alignItems: "center",
    gap: 12,
  },
  surveyLoadingText: {
    fontSize: 15,
  },
  surveyStatusCard: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  surveyStatusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  surveyStatusLabel: {
    fontSize: 14,
  },
  surveyStatusValue: {
    fontSize: 14,
    fontWeight: "600",
  },
  surveyLinkCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    gap: 10,
  },
  surveyLinkText: {
    flex: 1,
    fontSize: 14,
    color: "#0ea5e9",
  },
  surveySendButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#8b5cf6",
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  surveySendButtonDisabled: {
    opacity: 0.6,
  },
  surveySendButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  surveyHelpText: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 8,
    lineHeight: 18,
  },
});
