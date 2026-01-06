import { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Switch,
  Image,
  Modal,
  Animated,
  FlatList,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { ChevronLeft, ChevronRight, Send, Clock, Eye, X, Check, Users, User, Filter, Sparkles, FileText, Plus, Trash2, Edit3, ClipboardList } from "lucide-react-native";
import { supabase } from "@/lib/supabase/client";
import { Person } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";
import AttachmentPicker, { Attachment } from "@/components/messages/AttachmentPicker";
import GoogleDrivePicker from "@/components/messages/GoogleDrivePicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { sendBulkSurvey } from "@/lib/api/survey";

type RecipientMode = "individual" | "segment" | "bulk";
type Step = 1 | 2 | 3;

interface Segment {
  id: string;
  name: string;
  member_count: number;
  segment_type: "custom" | "smart";
}

interface BulkFilter {
  personType: "all" | "prospect" | "supporter";
  status: string;
}

interface MessageTemplate {
  id: string;
  name: string;
  content: string;
  createdAt: number;
}

const TEMPLATES_STORAGE_KEY = "@donor_ally_message_templates";

const MERGE_FIELDS = [
  { label: "First Name", value: "{{first_name}}" },
  { label: "Last Name", value: "{{last_name}}" },
  { label: "Full Name", value: "{{full_name}}" },
];

const STEP_TITLES = {
  1: "Choose Recipients",
  2: "Compose Message",
  3: "Preview & Send",
};

export default function ComposeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();

  // Step state
  const [currentStep, setCurrentStep] = useState<Step>(1);

  // Recipient state
  const [recipientMode, setRecipientMode] = useState<RecipientMode>("individual");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const [selectedRecipients, setSelectedRecipients] = useState<Person[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [selectedSegment, setSelectedSegment] = useState<Segment | null>(null);
  const [isLoadingSegments, setIsLoadingSegments] = useState(false);
  const [bulkFilter, setBulkFilter] = useState<BulkFilter>({
    personType: "all",
    status: "all",
  });
  const [bulkRecipientCount, setBulkRecipientCount] = useState(0);
  const [isLoadingCount, setIsLoadingCount] = useState(false);

  // Message state
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSurveyMode, setIsSurveyMode] = useState(false);

  // Scheduling state
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(new Date(Date.now() + 60 * 60 * 1000));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Attachment state
  const [showAttachmentPicker, setShowAttachmentPicker] = useState(false);
  const [showGoogleDrive, setShowGoogleDrive] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  // Templates state
  const [showTemplates, setShowTemplates] = useState(false);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");

  // Theme-based styles
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
    card: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
    text: { color: colors.text },
    textSecondary: { color: colors.textSecondary },
    input: {
      backgroundColor: isDark ? "#2c2c2e" : "#f2f2f7",
      color: colors.text,
    },
    searchInput: {
      backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea",
      color: colors.text,
    },
    modeButton: { backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea" },
    modeButtonActive: { backgroundColor: "#007aff" },
    segmentBg: { backgroundColor: isDark ? "#2c2c2e" : "#f2f2f7" },
    warningBg: { backgroundColor: isDark ? "#78350f" : "#fef3c7" },
    warningText: { color: isDark ? "#fcd34d" : "#92400e" },
    footer: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderTopColor: isDark ? "#38383a" : "#e5e5ea",
    },
    stepIndicator: { backgroundColor: isDark ? "#38383a" : "#e5e5ea" },
    stepIndicatorActive: { backgroundColor: "#007aff" },
    previewBubble: { backgroundColor: "#007aff" },
    previewBubbleInbound: { backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea" },
  }), [colors, isDark]);

  // Load segments and templates on mount
  useEffect(() => {
    loadSegments();
    loadTemplates();
  }, []);

  // Search for recipients
  useEffect(() => {
    if (recipientMode === "individual" && searchQuery.length >= 2) {
      const timeout = setTimeout(() => searchRecipients(), 300);
      return () => clearTimeout(timeout);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery, recipientMode]);

  // Calculate bulk recipient count
  useEffect(() => {
    if (recipientMode === "bulk") {
      calculateBulkCount();
    }
  }, [recipientMode, bulkFilter]);

  const loadSegments = async () => {
    setIsLoadingSegments(true);
    try {
      const { data, error } = await supabase
        .from("contact_segments")
        .select("id, name, member_count, segment_type")
        .order("name");

      if (error) throw error;
      setSegments(data || []);
    } catch (error) {
      console.error("Error loading segments:", error);
    } finally {
      setIsLoadingSegments(false);
    }
  };

  const loadTemplates = async () => {
    setIsLoadingTemplates(true);
    try {
      const stored = await AsyncStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as MessageTemplate[];
        setTemplates(parsed.sort((a, b) => b.createdAt - a.createdAt));
      }
    } catch (error) {
      console.error("Error loading templates:", error);
    } finally {
      setIsLoadingTemplates(false);
    }
  };

  const saveTemplate = async (name: string, content: string) => {
    try {
      const newTemplate: MessageTemplate = {
        id: Date.now().toString(),
        name: name.trim(),
        content: content.trim(),
        createdAt: Date.now(),
      };
      const updated = [newTemplate, ...templates];
      await AsyncStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(updated));
      setTemplates(updated);
      return true;
    } catch (error) {
      console.error("Error saving template:", error);
      Alert.alert("Error", "Failed to save template");
      return false;
    }
  };

  const deleteTemplate = async (id: string) => {
    try {
      const updated = templates.filter((t) => t.id !== id);
      await AsyncStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(updated));
      setTemplates(updated);
    } catch (error) {
      console.error("Error deleting template:", error);
      Alert.alert("Error", "Failed to delete template");
    }
  };

  const handleSaveCurrentMessage = async () => {
    if (!message.trim()) {
      Alert.alert("Empty Message", "Write a message first before saving as template");
      return;
    }
    setNewTemplateName("");
    setShowSaveTemplate(true);
  };

  const confirmSaveTemplate = async () => {
    if (!newTemplateName.trim()) {
      Alert.alert("Name Required", "Please enter a name for your template");
      return;
    }
    const success = await saveTemplate(newTemplateName, message);
    if (success) {
      setShowSaveTemplate(false);
      setNewTemplateName("");
      Alert.alert("Saved", "Template saved successfully");
    }
  };

  const insertTemplate = (template: MessageTemplate) => {
    setMessage(template.content);
    setShowTemplates(false);
  };

  const confirmDeleteTemplate = (template: MessageTemplate) => {
    Alert.alert(
      "Delete Template",
      `Are you sure you want to delete "${template.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteTemplate(template.id),
        },
      ]
    );
  };

  const searchRecipients = async () => {
    setIsSearching(true);
    try {
      const { data, error } = await supabase
        .from("people")
        .select("id, first_name, last_name, phone, person_type, profile_image_url")
        .is("archived_at", null)
        .not("phone", "is", null)
        .eq("sms_opt_out", false)
        .or(`first_name.ilike.%${searchQuery}%,last_name.ilike.%${searchQuery}%,phone.ilike.%${searchQuery}%`)
        .limit(10);

      if (error) throw error;
      setSearchResults(data || []);
    } catch (error) {
      console.error("Error searching:", error);
    } finally {
      setIsSearching(false);
    }
  };

  const calculateBulkCount = async () => {
    setIsLoadingCount(true);
    try {
      let query = supabase
        .from("people")
        .select("id", { count: "exact", head: true })
        .is("archived_at", null)
        .not("phone", "is", null)
        .eq("sms_opt_out", false);

      if (bulkFilter.personType !== "all") {
        query = query.eq("person_type", bulkFilter.personType);
      }

      if (bulkFilter.status !== "all") {
        query = query.or(
          `prospect_status.eq.${bulkFilter.status},supporter_status.eq.${bulkFilter.status}`
        );
      }

      const { count, error } = await query;
      if (error) throw error;
      setBulkRecipientCount(count || 0);
    } catch (error) {
      console.error("Error calculating count:", error);
    } finally {
      setIsLoadingCount(false);
    }
  };

  const toggleRecipient = (person: Person) => {
    setSelectedRecipients((prev) => {
      const exists = prev.find((p) => p.id === person.id);
      if (exists) {
        return prev.filter((p) => p.id !== person.id);
      }
      return [...prev, person];
    });
    setSearchQuery("");
    setSearchResults([]);
  };

  const getRecipientCount = () => {
    switch (recipientMode) {
      case "individual":
        return selectedRecipients.length;
      case "segment":
        return selectedSegment?.member_count || 0;
      case "bulk":
        return bulkRecipientCount;
    }
  };

  const getRecipientSummary = () => {
    switch (recipientMode) {
      case "individual":
        if (selectedRecipients.length === 1) {
          return selectedRecipients[0].first_name + " " + (selectedRecipients[0].last_name || "");
        }
        return `${selectedRecipients.length} people`;
      case "segment":
        return selectedSegment?.name || "No segment selected";
      case "bulk":
        return `${bulkRecipientCount} recipients`;
    }
  };

  // Detect if message contains emoji or other Unicode characters requiring UCS-2 encoding
  const containsUnicode = (text: string): boolean => {
    const gsmRegex = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑܧ¿a-zäöñüà\r\n]*$/;
    return !gsmRegex.test(text);
  };

  const getCharacterInfo = () => {
    const length = message.length;
    const hasUnicode = containsUnicode(message);
    const hasAttachments = attachments.length > 0;

    if (hasAttachments) {
      return { length, maxLength: 1600, segments: 1, isLong: false, isMMS: true, hasUnicode, charsPerSegment: 1600 };
    }

    const singleLimit = hasUnicode ? 70 : 160;
    const concatLimit = hasUnicode ? 67 : 153;

    let segments: number;
    let charsPerSegment: number;

    if (length <= singleLimit) {
      segments = 1;
      charsPerSegment = singleLimit;
    } else {
      segments = Math.ceil(length / concatLimit);
      charsPerSegment = concatLimit;
    }

    return { length, maxLength: 1600, segments, isLong: segments > 1, isMMS: false, hasUnicode, charsPerSegment };
  };

  const insertMergeField = (field: string) => {
    setMessage((prev) => prev + field);
  };

  const getPreviewMessage = () => {
    const sampleName = selectedRecipients.length > 0
      ? selectedRecipients[0].first_name
      : "John";
    const sampleLastName = selectedRecipients.length > 0
      ? (selectedRecipients[0].last_name || "Smith")
      : "Smith";

    return message
      .replace(/\{\{first_name\}\}/gi, sampleName)
      .replace(/\{\{last_name\}\}/gi, sampleLastName)
      .replace(/\{\{full_name\}\}/gi, `${sampleName} ${sampleLastName}`);
  };

  const handleDateChange = (event: any, date?: Date) => {
    setShowDatePicker(false);
    if (date) {
      const newDate = new Date(date);
      newDate.setHours(scheduledDate.getHours());
      newDate.setMinutes(scheduledDate.getMinutes());
      setScheduledDate(newDate);
    }
  };

  const handleTimeChange = (event: any, date?: Date) => {
    setShowTimePicker(false);
    if (date) {
      const newDate = new Date(scheduledDate);
      newDate.setHours(date.getHours());
      newDate.setMinutes(date.getMinutes());
      setScheduledDate(newDate);
    }
  };

  const formatScheduledTime = (date: Date) => {
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const isTomorrow = date.toDateString() === tomorrow.toDateString();

    const timeStr = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

    if (isToday) return `Today at ${timeStr}`;
    if (isTomorrow) return `Tomorrow at ${timeStr}`;
    return `${date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} at ${timeStr}`;
  };

  const handleGoogleDriveSelect = (file: { name: string }, shareableLink: string) => {
    setMessage(prev => prev + (prev ? " " : "") + shareableLink);
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const canProceedToStep2 = () => {
    return getRecipientCount() > 0;
  };

  const canProceedToStep3 = () => {
    if (isSurveyMode) return true; // Survey mode doesn't need message content
    return message.trim().length > 0 || attachments.length > 0;
  };

  const handleNext = () => {
    if (currentStep === 1 && canProceedToStep2()) {
      setCurrentStep(2);
    } else if (currentStep === 2 && canProceedToStep3()) {
      setCurrentStep(3);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((currentStep - 1) as Step);
    } else {
      router.back();
    }
  };

  const handleSend = async () => {
    const recipientCount = getRecipientCount();

    if (isSurveyMode) {
      // Survey mode
      if (recipientCount > 1) {
        Alert.alert(
          "Send Surveys",
          `Send supporter survey to ${recipientCount} recipients? Each person will receive a personalized survey link.`,
          [
            { text: "Cancel", style: "cancel" },
            { text: "Send Surveys", onPress: sendSurveys },
          ]
        );
      } else {
        sendSurveys();
      }
    } else {
      // Regular message mode
      if (recipientCount > 1) {
        Alert.alert(
          isScheduled ? "Schedule Message" : "Send Message",
          `${isScheduled ? "Schedule" : "Send"} this message to ${recipientCount} recipients?`,
          [
            { text: "Cancel", style: "cancel" },
            { text: isScheduled ? "Schedule" : "Send", onPress: sendMessage },
          ]
        );
      } else {
        sendMessage();
      }
    }
  };

  const sendSurveys = async () => {
    setIsSending(true);
    try {
      let options: Parameters<typeof sendBulkSurvey>[0] = {};

      if (recipientMode === "individual") {
        options.personIds = selectedRecipients.map((p) => p.id);
      } else if (recipientMode === "segment") {
        options.segmentId = selectedSegment?.id;
      } else {
        options.filter = {
          personType: bulkFilter.personType === "all" ? undefined : bulkFilter.personType,
          status: bulkFilter.status === "all" ? undefined : bulkFilter.status,
        };
      }

      const result = await sendBulkSurvey(options);

      if (result.success) {
        Alert.alert(
          "Surveys Sent",
          `Successfully sent surveys to ${result.sentCount} recipient${result.sentCount !== 1 ? "s" : ""}${
            result.failedCount && result.failedCount > 0 ? `. ${result.failedCount} failed.` : ""
          }`,
          [{ text: "OK", onPress: () => router.back() }]
        );
      } else {
        throw new Error(result.error || "Failed to send surveys");
      }
    } catch (error) {
      console.error("Error sending surveys:", error);
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to send surveys"
      );
    } finally {
      setIsSending(false);
    }
  };

  const sendMessage = async () => {
    setIsSending(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();

      const mediaUrls = attachments.map(a => a.publicUrl).filter(Boolean);
      let requestBody: any = {
        content: message,
        ...(mediaUrls.length > 0 && { mediaUrls }),
        ...(isScheduled && { scheduledFor: scheduledDate.toISOString() }),
      };

      if (recipientMode === "individual") {
        requestBody.personIds = selectedRecipients.map((p) => p.id);
      } else if (recipientMode === "segment") {
        requestBody.segmentId = selectedSegment?.id;
      } else {
        requestBody.filter = {
          personType: bulkFilter.personType === "all" ? undefined : bulkFilter.personType,
          status: bulkFilter.status === "all" ? undefined : bulkFilter.status,
        };
      }

      const response = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/api/sms/bulk`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify(requestBody),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to send messages");
      }

      const result = await response.json();

      const actionVerb = isScheduled ? "scheduled" : "sent";
      Alert.alert(
        isScheduled ? "Messages Scheduled" : "Messages Sent",
        `Successfully ${actionVerb} ${result.sentCount || result.scheduledCount || getRecipientCount()} message${(result.sentCount || result.scheduledCount || getRecipientCount()) !== 1 ? "s" : ""}${
          result.failedCount > 0 ? `. ${result.failedCount} failed.` : ""
        }${isScheduled ? ` for ${formatScheduledTime(scheduledDate)}` : ""}`,
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch (error) {
      console.error("Error sending:", error);
      Alert.alert(
        "Error",
        error instanceof Error ? error.message : "Failed to send messages"
      );
    } finally {
      setIsSending(false);
    }
  };

  const charInfo = getCharacterInfo();
  const recipientCount = getRecipientCount();

  const getPersonAvatar = (person: Person, size = 32) => {
    const initials = `${person.first_name[0]}${person.last_name?.[0] || ""}`;
    const bgColor = person.person_type === "supporter" ? "#22c55e" : "#3b82f6";

    if (person.profile_image_url) {
      return (
        <Image
          source={{ uri: person.profile_image_url }}
          style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
        />
      );
    }
    return (
      <View style={[styles.avatarPlaceholder, { backgroundColor: bgColor, width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.avatarText, { fontSize: size * 0.4 }]}>{initials}</Text>
      </View>
    );
  };

  // Step 1: Recipients
  const renderStep1 = () => (
    <ScrollView
      style={styles.stepContent}
      contentContainerStyle={styles.stepContentInner}
      keyboardShouldPersistTaps="handled"
    >
      {/* Mode Selector */}
      <View style={styles.modeSelector}>
        {([
          { mode: "individual" as RecipientMode, icon: User, label: "People" },
          { mode: "segment" as RecipientMode, icon: Users, label: "Segment" },
          { mode: "bulk" as RecipientMode, icon: Filter, label: "Filter" },
        ]).map(({ mode, icon: Icon, label }) => (
          <TouchableOpacity
            key={mode}
            style={[
              styles.modeButton,
              themedStyles.modeButton,
              recipientMode === mode && themedStyles.modeButtonActive,
            ]}
            onPress={() => setRecipientMode(mode)}
          >
            <Icon
              size={18}
              color={recipientMode === mode ? "#fff" : colors.textSecondary}
              strokeWidth={2}
            />
            <Text style={[
              styles.modeButtonText,
              { color: recipientMode === mode ? "#fff" : colors.textSecondary }
            ]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Individual Mode */}
      {recipientMode === "individual" && (
        <View style={styles.recipientSection}>
          <View style={[styles.searchContainer, themedStyles.searchInput]}>
            <FontAwesome name="search" size={16} color={colors.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search by name or phone..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")}>
                <FontAwesome name="times-circle" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Selected Recipients */}
          {selectedRecipients.length > 0 && (
            <View style={[styles.selectedSection, themedStyles.card]}>
              <Text style={[styles.selectedLabel, themedStyles.textSecondary]}>
                Selected ({selectedRecipients.length})
              </Text>
              <View style={styles.selectedList}>
                {selectedRecipients.map((person) => (
                  <TouchableOpacity
                    key={person.id}
                    style={styles.selectedChip}
                    onPress={() => toggleRecipient(person)}
                  >
                    {getPersonAvatar(person, 28)}
                    <Text style={[styles.selectedChipText, themedStyles.text]}>
                      {person.first_name}
                    </Text>
                    <View style={styles.removeChip}>
                      <X size={12} color="#fff" strokeWidth={3} />
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Search Results */}
          {isSearching ? (
            <ActivityIndicator style={styles.loader} color="#007aff" />
          ) : searchResults.length > 0 && (
            <View style={[styles.searchResults, themedStyles.card]}>
              {searchResults.map((person) => {
                const isSelected = selectedRecipients.some((p) => p.id === person.id);
                return (
                  <TouchableOpacity
                    key={person.id}
                    style={[
                      styles.searchResultItem,
                      isSelected && { backgroundColor: isDark ? "#0a84ff22" : "#007aff10" }
                    ]}
                    onPress={() => toggleRecipient(person)}
                  >
                    {getPersonAvatar(person, 44)}
                    <View style={styles.searchResultInfo}>
                      <Text style={[styles.searchResultName, themedStyles.text]}>
                        {person.first_name} {person.last_name || ""}
                      </Text>
                      <Text style={[styles.searchResultPhone, themedStyles.textSecondary]}>
                        {person.phone}
                      </Text>
                    </View>
                    {isSelected && (
                      <View style={styles.checkCircle}>
                        <Check size={14} color="#fff" strokeWidth={3} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {selectedRecipients.length === 0 && searchResults.length === 0 && !isSearching && (
            <View style={styles.emptyState}>
              <Users size={48} color={colors.textSecondary} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, themedStyles.text]}>Add Recipients</Text>
              <Text style={[styles.emptyText, themedStyles.textSecondary]}>
                Search for people to send your message to
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Segment Mode */}
      {recipientMode === "segment" && (
        <View style={styles.recipientSection}>
          {isLoadingSegments ? (
            <ActivityIndicator style={styles.loader} color="#007aff" />
          ) : segments.length === 0 ? (
            <View style={styles.emptyState}>
              <Users size={48} color={colors.textSecondary} strokeWidth={1.5} />
              <Text style={[styles.emptyTitle, themedStyles.text]}>No Segments</Text>
              <Text style={[styles.emptyText, themedStyles.textSecondary]}>
                Create segments in the web dashboard
              </Text>
            </View>
          ) : (
            <View style={styles.segmentList}>
              {segments.map((segment) => (
                <TouchableOpacity
                  key={segment.id}
                  style={[
                    styles.segmentItem,
                    themedStyles.card,
                    selectedSegment?.id === segment.id && styles.segmentItemSelected
                  ]}
                  onPress={() => setSelectedSegment(segment)}
                >
                  <View style={[styles.segmentIcon, { backgroundColor: isDark ? "#0a84ff22" : "#007aff15" }]}>
                    {segment.segment_type === "smart" ? (
                      <Sparkles size={18} color="#007aff" />
                    ) : (
                      <Users size={18} color="#007aff" />
                    )}
                  </View>
                  <View style={styles.segmentInfo}>
                    <Text style={[styles.segmentName, themedStyles.text]}>
                      {segment.name}
                    </Text>
                    <Text style={[styles.segmentCount, themedStyles.textSecondary]}>
                      {segment.member_count} member{segment.member_count !== 1 ? "s" : ""}
                    </Text>
                  </View>
                  {selectedSegment?.id === segment.id && (
                    <View style={styles.checkCircle}>
                      <Check size={14} color="#fff" strokeWidth={3} />
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Bulk Filter Mode */}
      {recipientMode === "bulk" && (
        <View style={styles.recipientSection}>
          <View style={[styles.filterCard, themedStyles.card]}>
            <Text style={[styles.filterLabel, themedStyles.textSecondary]}>Person Type</Text>
            <View style={styles.filterRow}>
              {(["all", "prospect", "supporter"] as const).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.filterChip,
                    themedStyles.segmentBg,
                    bulkFilter.personType === type && styles.filterChipActive
                  ]}
                  onPress={() => setBulkFilter((prev) => ({ ...prev, personType: type }))}
                >
                  <Text style={[
                    styles.filterChipText,
                    { color: bulkFilter.personType === type ? "#fff" : colors.text }
                  ]}>
                    {type === "all" ? "All" : type.charAt(0).toUpperCase() + type.slice(1) + "s"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.filterLabel, themedStyles.textSecondary, { marginTop: 20 }]}>
              Status
            </Text>
            <View style={styles.filterRow}>
              {["all", "new", "contacted", "follow_up_needed", "active"].map((status) => (
                <TouchableOpacity
                  key={status}
                  style={[
                    styles.filterChip,
                    themedStyles.segmentBg,
                    bulkFilter.status === status && styles.filterChipActive
                  ]}
                  onPress={() => setBulkFilter((prev) => ({ ...prev, status }))}
                >
                  <Text style={[
                    styles.filterChipText,
                    { color: bulkFilter.status === status ? "#fff" : colors.text }
                  ]}>
                    {status === "all" ? "All" : status.replace(/_/g, " ")}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={[styles.recipientCounter, themedStyles.card]}>
            {isLoadingCount ? (
              <ActivityIndicator size="small" color="#007aff" />
            ) : (
              <>
                <Users size={24} color="#007aff" />
                <View>
                  <Text style={[styles.recipientCountNumber, { color: colors.text }]}>
                    {bulkRecipientCount}
                  </Text>
                  <Text style={[styles.recipientCountLabel, themedStyles.textSecondary]}>
                    recipients match
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );

  // Step 2: Compose Message (content only, KeyboardAvoidingView wraps entire screen)
  const renderStep2Content = () => (
    <ScrollView
      style={styles.stepContent}
      contentContainerStyle={styles.stepContentInner}
      keyboardShouldPersistTaps="handled"
    >
        {/* Recipient Summary */}
        <View style={[styles.recipientSummary, themedStyles.card]}>
          <Text style={[styles.recipientSummaryLabel, themedStyles.textSecondary]}>To:</Text>
          <Text style={[styles.recipientSummaryText, themedStyles.text]} numberOfLines={1}>
            {getRecipientSummary()}
          </Text>
          <TouchableOpacity onPress={() => setCurrentStep(1)}>
            <Text style={styles.editLink}>Edit</Text>
          </TouchableOpacity>
        </View>

        {/* Message Type Toggle */}
        <View style={[styles.messageTypeToggle, themedStyles.card]}>
          <TouchableOpacity
            style={[
              styles.messageTypeOption,
              !isSurveyMode && styles.messageTypeOptionActive,
            ]}
            onPress={() => setIsSurveyMode(false)}
          >
            <FileText size={18} color={!isSurveyMode ? "#fff" : colors.textSecondary} strokeWidth={2} />
            <Text style={[
              styles.messageTypeOptionText,
              { color: !isSurveyMode ? "#fff" : colors.textSecondary }
            ]}>
              Custom Message
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.messageTypeOption,
              isSurveyMode && styles.messageTypeOptionSurvey,
            ]}
            onPress={() => setIsSurveyMode(true)}
          >
            <ClipboardList size={18} color={isSurveyMode ? "#fff" : colors.textSecondary} strokeWidth={2} />
            <Text style={[
              styles.messageTypeOptionText,
              { color: isSurveyMode ? "#fff" : colors.textSecondary }
            ]}>
              Supporter Survey
            </Text>
          </TouchableOpacity>
        </View>

        {/* Survey Mode Content */}
        {isSurveyMode ? (
          <View style={[styles.surveyModeCard, themedStyles.card]}>
            <View style={styles.surveyModeHeader}>
              <ClipboardList size={32} color="#8b5cf6" strokeWidth={1.5} />
              <Text style={[styles.surveyModeTitle, themedStyles.text]}>
                Supporter Info Survey
              </Text>
            </View>
            <Text style={[styles.surveyModeDescription, themedStyles.textSecondary]}>
              Send a personalized survey link to each recipient. The survey collects:
            </Text>
            <View style={styles.surveyFeatureList}>
              <Text style={[styles.surveyFeatureItem, themedStyles.text]}>• Giving motivation</Text>
              <Text style={[styles.surveyFeatureItem, themedStyles.text]}>• Birthday & anniversary</Text>
              <Text style={[styles.surveyFeatureItem, themedStyles.text]}>• Family information</Text>
              <Text style={[styles.surveyFeatureItem, themedStyles.text]}>• Communication preferences</Text>
              <Text style={[styles.surveyFeatureItem, themedStyles.text]}>• Prayer requests</Text>
            </View>
            <View style={[styles.surveyModeNote, { backgroundColor: isDark ? "#1e3a5f" : "#eff6ff" }]}>
              <FontAwesome name="info-circle" size={14} color="#3b82f6" />
              <Text style={[styles.surveyModeNoteText, { color: isDark ? "#93c5fd" : "#1e40af" }]}>
                Responses automatically update each supporter's profile
              </Text>
            </View>
          </View>
        ) : (
          <>
        {/* Templates Row */}
        <View style={[styles.templatesRow, themedStyles.card]}>
          <TouchableOpacity
            style={styles.templatesButton}
            onPress={() => setShowTemplates(true)}
          >
            <FileText size={18} color="#007aff" />
            <Text style={styles.templatesButtonText}>
              {templates.length > 0 ? `Templates (${templates.length})` : "Templates"}
            </Text>
          </TouchableOpacity>
          {message.trim().length > 0 && (
            <TouchableOpacity
              style={styles.saveTemplateButton}
              onPress={handleSaveCurrentMessage}
            >
              <Plus size={16} color="#22c55e" />
              <Text style={styles.saveTemplateButtonText}>Save as Template</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Message Input Card */}
        <View style={[styles.messageCard, themedStyles.card]}>
          {/* Merge Fields */}
          <View style={styles.mergeFieldsContainer}>
            <Text style={[styles.mergeLabel, themedStyles.textSecondary]}>Personalize:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {MERGE_FIELDS.map((field) => (
                <TouchableOpacity
                  key={field.value}
                  style={[styles.mergeButton, themedStyles.warningBg]}
                  onPress={() => insertMergeField(field.value)}
                >
                  <Text style={[styles.mergeButtonText, themedStyles.warningText]}>
                    + {field.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Message Input */}
          <TextInput
            style={[styles.messageInput, themedStyles.input]}
            placeholder="Type your message..."
            placeholderTextColor={colors.textSecondary}
            value={message}
            onChangeText={setMessage}
            multiline
            maxLength={1600}
          />

          {/* Character Count */}
          <View style={styles.charCountRow}>
            <View style={styles.charCountBadges}>
              {charInfo.hasUnicode && !charInfo.isMMS && (
                <View style={[styles.badge, themedStyles.warningBg]}>
                  <Text style={{ fontSize: 12 }}>😀</Text>
                  <Text style={[styles.badgeText, themedStyles.warningText]}>
                    {charInfo.isLong ? `${charInfo.segments} segments` : "70 char limit"}
                  </Text>
                </View>
              )}
              {charInfo.isLong && !charInfo.hasUnicode && !charInfo.isMMS && (
                <View style={[styles.badge, themedStyles.warningBg]}>
                  <FontAwesome name="exclamation-triangle" size={12} color={isDark ? "#fcd34d" : "#f59e0b"} />
                  <Text style={[styles.badgeText, themedStyles.warningText]}>
                    {charInfo.segments} segments
                  </Text>
                </View>
              )}
              {charInfo.isMMS && (
                <View style={[styles.badge, { backgroundColor: isDark ? "#1e3a5f" : "#dbeafe" }]}>
                  <FontAwesome name="image" size={12} color={isDark ? "#60a5fa" : "#2563eb"} />
                  <Text style={[styles.badgeText, { color: isDark ? "#60a5fa" : "#2563eb" }]}>
                    MMS
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.charCountText, themedStyles.textSecondary]}>
              {charInfo.length} / {charInfo.isMMS ? "1600" : charInfo.charsPerSegment}
            </Text>
          </View>

          {/* Attachments */}
          <TouchableOpacity
            style={[styles.attachButton, { borderColor: isDark ? "#48484a" : "#c6c6c8" }]}
            onPress={() => setShowAttachmentPicker(true)}
          >
            <FontAwesome name="paperclip" size={18} color="#007aff" />
            <Text style={styles.attachButtonText}>
              {attachments.length > 0
                ? `${attachments.length} attachment${attachments.length > 1 ? "s" : ""}`
                : "Add photo or file"
              }
            </Text>
          </TouchableOpacity>

          {attachments.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.attachmentList}>
              {attachments.map((attachment, index) => (
                <View key={index} style={styles.attachmentThumb}>
                  {attachment.type === "image" ? (
                    <Image source={{ uri: attachment.uri }} style={styles.thumbImage} />
                  ) : (
                    <View style={[styles.thumbFile, themedStyles.segmentBg]}>
                      <FontAwesome name="file" size={20} color={colors.textSecondary} />
                    </View>
                  )}
                  <TouchableOpacity
                    style={styles.removeAttachment}
                    onPress={() => removeAttachment(index)}
                  >
                    <X size={10} color="#fff" strokeWidth={3} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Schedule Toggle */}
        <View style={[styles.scheduleCard, themedStyles.card]}>
          <View style={styles.scheduleHeader}>
            <View style={styles.scheduleHeaderLeft}>
              <Clock size={20} color={isScheduled ? "#f59e0b" : colors.textSecondary} />
              <Text style={[styles.scheduleTitle, themedStyles.text]}>
                Schedule for later
              </Text>
            </View>
            <Switch
              value={isScheduled}
              onValueChange={setIsScheduled}
              trackColor={{ false: isDark ? "#48484a" : "#e5e5ea", true: "#fcd34d" }}
              thumbColor={isScheduled ? "#f59e0b" : isDark ? "#f4f4f5" : "#fff"}
            />
          </View>

          {isScheduled && (
            <View style={styles.scheduleOptions}>
              <TouchableOpacity
                style={[styles.schedulePickerButton, themedStyles.segmentBg]}
                onPress={() => setShowDatePicker(true)}
              >
                <FontAwesome name="calendar" size={16} color="#007aff" />
                <Text style={[styles.schedulePickerText, { color: colors.text }]}>
                  {scheduledDate.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.schedulePickerButton, themedStyles.segmentBg]}
                onPress={() => setShowTimePicker(true)}
              >
                <Clock size={16} color="#007aff" />
                <Text style={[styles.schedulePickerText, { color: colors.text }]}>
                  {scheduledDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
          </>
        )}
    </ScrollView>
  );

  // Step 3: Preview & Send
  const renderStep3 = () => (
    <ScrollView
      style={styles.stepContent}
      contentContainerStyle={[styles.stepContentInner, styles.previewContent]}
    >
      {/* Survey Preview */}
      {isSurveyMode ? (
        <View style={styles.previewSection}>
          <Text style={[styles.previewSectionTitle, themedStyles.textSecondary]}>
            SURVEY PREVIEW
          </Text>

          <View style={[styles.surveyPreviewCard, themedStyles.card]}>
            <View style={styles.surveyPreviewHeader}>
              <ClipboardList size={40} color="#8b5cf6" strokeWidth={1.5} />
              <View style={styles.surveyPreviewHeaderText}>
                <Text style={[styles.surveyPreviewTitle, themedStyles.text]}>
                  Supporter Info Survey
                </Text>
                <Text style={[styles.surveyPreviewSubtitle, themedStyles.textSecondary]}>
                  Personalized link for each recipient
                </Text>
              </View>
            </View>

            <View style={styles.surveyPreviewSample}>
              <Text style={[styles.surveyPreviewSampleLabel, themedStyles.textSecondary]}>
                Sample message:
              </Text>
              <View style={[styles.surveyPreviewBubble, { backgroundColor: "#8b5cf6" }]}>
                <Text style={styles.surveyPreviewBubbleText}>
                  Hi {selectedRecipients.length > 0 ? selectedRecipients[0].first_name : "John"}! We'd love to know you better. Please take a moment to fill out this quick survey:{"\n\n"}https://app.donorally.com/survey/abc123
                </Text>
              </View>
            </View>
          </View>
        </View>
      ) : (
      /* Message Preview */
      <View style={styles.previewSection}>
        <Text style={[styles.previewSectionTitle, themedStyles.textSecondary]}>
          MESSAGE PREVIEW
        </Text>

        <View style={[styles.previewPhone, themedStyles.card]}>
          {/* Phone header */}
          <View style={styles.previewPhoneHeader}>
            <View style={styles.previewPhoneHeaderLeft}>
              <ChevronLeft size={20} color="#007aff" />
              <View style={styles.previewPhoneAvatar}>
                {selectedRecipients.length > 0 ? (
                  getPersonAvatar(selectedRecipients[0], 32)
                ) : (
                  <View style={[styles.avatarPlaceholder, { backgroundColor: "#007aff", width: 32, height: 32, borderRadius: 16 }]}>
                    <Text style={[styles.avatarText, { fontSize: 13 }]}>
                      {recipientMode === "individual" ? "?" : recipientCount.toString()}
                    </Text>
                  </View>
                )}
              </View>
              <View>
                <Text style={[styles.previewPhoneName, themedStyles.text]}>
                  {getRecipientSummary()}
                </Text>
              </View>
            </View>
          </View>

          {/* Message bubbles */}
          <View style={styles.previewMessages}>
            {/* Outbound message */}
            <View style={styles.previewMessageRow}>
              <View style={[styles.previewBubble, themedStyles.previewBubble]}>
                <Text style={styles.previewBubbleText}>{getPreviewMessage()}</Text>
                {attachments.length > 0 && (
                  <View style={styles.previewAttachments}>
                    {attachments.slice(0, 2).map((att, i) => (
                      att.type === "image" ? (
                        <Image key={i} source={{ uri: att.uri }} style={styles.previewAttachmentImage} />
                      ) : (
                        <View key={i} style={styles.previewAttachmentFile}>
                          <FontAwesome name="file" size={16} color="#fff" />
                        </View>
                      )
                    ))}
                    {attachments.length > 2 && (
                      <View style={styles.previewAttachmentMore}>
                        <Text style={styles.previewAttachmentMoreText}>+{attachments.length - 2}</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
              <Text style={[styles.previewTimestamp, themedStyles.textSecondary]}>
                {isScheduled ? formatScheduledTime(scheduledDate) : "Now"}
              </Text>
            </View>
          </View>
        </View>
      </View>
      )}

      {/* Summary */}
      <View style={[styles.summaryCard, themedStyles.card]}>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, themedStyles.textSecondary]}>Recipients</Text>
          <Text style={[styles.summaryValue, themedStyles.text]}>{recipientCount}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, themedStyles.textSecondary]}>Message Type</Text>
          <Text style={[styles.summaryValue, { color: isSurveyMode ? "#8b5cf6" : colors.text }]}>
            {isSurveyMode ? "Supporter Survey" : `${charInfo.isMMS ? "MMS" : "SMS"} (${charInfo.segments} segment${charInfo.segments !== 1 ? "s" : ""})`}
          </Text>
        </View>
        {isScheduled && !isSurveyMode && (
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, themedStyles.textSecondary]}>Scheduled For</Text>
            <Text style={[styles.summaryValue, { color: "#f59e0b" }]}>
              {formatScheduledTime(scheduledDate)}
            </Text>
          </View>
        )}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
      {/* Header */}
      <View style={[styles.header, themedStyles.footer]}>
        <TouchableOpacity onPress={handleBack} style={styles.headerBackButton}>
          <ChevronLeft size={28} color="#007aff" />
          {currentStep > 1 && (
            <Text style={styles.headerBackText}>Back</Text>
          )}
        </TouchableOpacity>
        <Text style={[styles.headerTitle, themedStyles.text]}>{STEP_TITLES[currentStep]}</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.headerCloseButton}
        >
          <X size={22} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Step indicators */}
      <View style={[styles.stepIndicatorBar, { backgroundColor: isDark ? "#1c1c1e" : "#fff" }]}>
        {[1, 2, 3].map((step) => (
          <View
            key={step}
            style={[
              styles.stepDot,
              themedStyles.stepIndicator,
              step <= currentStep && themedStyles.stepIndicatorActive,
            ]}
          />
        ))}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {/* Content */}
        {currentStep === 1 && renderStep1()}
        {currentStep === 2 && renderStep2Content()}
        {currentStep === 3 && renderStep3()}

        {/* Footer */}
        <View style={[styles.footer, themedStyles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {currentStep < 3 ? (
          <TouchableOpacity
            style={[
              styles.nextButton,
              (currentStep === 1 && !canProceedToStep2()) && styles.buttonDisabled,
              (currentStep === 2 && !canProceedToStep3()) && styles.buttonDisabled,
            ]}
            onPress={handleNext}
            disabled={(currentStep === 1 && !canProceedToStep2()) || (currentStep === 2 && !canProceedToStep3())}
          >
            <Text style={styles.nextButtonText}>
              {currentStep === 1
                ? `Continue with ${recipientCount} recipient${recipientCount !== 1 ? "s" : ""}`
                : "Preview Message"
              }
            </Text>
            <ChevronRight size={20} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.sendButton,
              isScheduled && !isSurveyMode && styles.scheduleButton,
              isSurveyMode && styles.surveySendButton,
            ]}
            onPress={handleSend}
            disabled={isSending}
          >
            {isSending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                {isSurveyMode ? (
                  <ClipboardList size={20} color="#fff" />
                ) : isScheduled ? (
                  <Clock size={20} color="#fff" />
                ) : (
                  <Send size={20} color="#fff" />
                )}
                <Text style={styles.sendButtonText}>
                  {isSurveyMode
                    ? `Send Survey to ${recipientCount} Recipient${recipientCount !== 1 ? "s" : ""}`
                    : isScheduled
                      ? "Schedule Message"
                      : "Send Now"
                  }
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
      </KeyboardAvoidingView>

      {/* Date/Time Pickers */}
      {showDatePicker && (
        <DateTimePicker
          value={scheduledDate}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={handleDateChange}
          minimumDate={new Date()}
        />
      )}

      {showTimePicker && (
        <DateTimePicker
          value={scheduledDate}
          mode="time"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={handleTimeChange}
        />
      )}

      {/* Modals */}
      <AttachmentPicker
        visible={showAttachmentPicker}
        onClose={() => setShowAttachmentPicker(false)}
        attachments={attachments}
        onAttachmentsChange={setAttachments}
        onOpenGoogleDrive={() => {
          setShowAttachmentPicker(false);
          setShowGoogleDrive(true);
        }}
      />

      <GoogleDrivePicker
        visible={showGoogleDrive}
        onClose={() => setShowGoogleDrive(false)}
        onSelectFile={handleGoogleDriveSelect}
      />

      {/* Templates Modal */}
      <Modal
        visible={showTemplates}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowTemplates(false)}
      >
        <SafeAreaView style={[styles.modalContainer, themedStyles.container]} edges={["top"]}>
          <View style={[styles.modalHeader, themedStyles.footer]}>
            <Text style={[styles.modalTitle, themedStyles.text]}>Message Templates</Text>
            <TouchableOpacity
              onPress={() => setShowTemplates(false)}
              style={styles.modalCloseButton}
            >
              <X size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {isLoadingTemplates ? (
            <ActivityIndicator style={{ marginTop: 40 }} color="#007aff" />
          ) : templates.length === 0 ? (
            <View style={styles.templatesEmpty}>
              <FileText size={48} color={colors.textTertiary} strokeWidth={1.5} />
              <Text style={[styles.templatesEmptyTitle, themedStyles.text]}>No Templates Yet</Text>
              <Text style={[styles.templatesEmptyText, themedStyles.textSecondary]}>
                Write a message and tap "Save as Template" to save it for later use
              </Text>
            </View>
          ) : (
            <FlatList
              data={templates}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.templatesList}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.templateItem, themedStyles.card]}
                  onPress={() => insertTemplate(item)}
                  activeOpacity={0.7}
                >
                  <View style={styles.templateContent}>
                    <Text style={[styles.templateName, themedStyles.text]}>{item.name}</Text>
                    <Text
                      style={[styles.templatePreview, themedStyles.textSecondary]}
                      numberOfLines={2}
                    >
                      {item.content}
                    </Text>
                    <Text style={[styles.templateMeta, { color: colors.textTertiary }]}>
                      {new Date(item.createdAt).toLocaleDateString()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.templateDeleteButton}
                    onPress={() => confirmDeleteTemplate(item)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Trash2 size={18} color="#ef4444" />
                  </TouchableOpacity>
                </TouchableOpacity>
              )}
            />
          )}
        </SafeAreaView>
      </Modal>

      {/* Save Template Modal */}
      <Modal
        visible={showSaveTemplate}
        animationType="fade"
        transparent
        onRequestClose={() => setShowSaveTemplate(false)}
      >
        <View style={styles.saveTemplateOverlay}>
          <View style={[styles.saveTemplateModal, themedStyles.card]}>
            <Text style={[styles.saveTemplateTitle, themedStyles.text]}>Save Template</Text>
            <Text style={[styles.saveTemplateSubtitle, themedStyles.textSecondary]}>
              Give your template a name
            </Text>
            <TextInput
              style={[styles.saveTemplateInput, themedStyles.input]}
              placeholder="e.g., Welcome Message, Follow Up..."
              placeholderTextColor={colors.textTertiary}
              value={newTemplateName}
              onChangeText={setNewTemplateName}
              autoFocus
            />
            <View style={styles.saveTemplateActions}>
              <TouchableOpacity
                style={styles.saveTemplateCancelButton}
                onPress={() => setShowSaveTemplate(false)}
              >
                <Text style={[styles.saveTemplateCancelText, themedStyles.text]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveTemplateSaveButton,
                  !newTemplateName.trim() && styles.buttonDisabled
                ]}
                onPress={confirmSaveTemplate}
                disabled={!newTemplateName.trim()}
              >
                <Text style={styles.saveTemplateSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  headerBackButton: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 70,
  },
  headerBackText: {
    fontSize: 17,
    color: "#007aff",
    marginLeft: -4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  headerCloseButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  stepIndicatorBar: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.2)",
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stepContent: {
    flex: 1,
  },
  stepContentInner: {
    padding: 16,
    gap: 16,
  },
  // Mode Selector
  modeSelector: {
    flexDirection: "row",
    gap: 10,
  },
  modeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  modeButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
  // Recipients
  recipientSection: {
    gap: 16,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  selectedSection: {
    borderRadius: 12,
    padding: 14,
  },
  selectedLabel: {
    fontSize: 13,
    fontWeight: "500",
    marginBottom: 10,
  },
  selectedList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  selectedChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,122,255,0.1)",
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 8,
    borderRadius: 20,
    gap: 8,
  },
  selectedChipText: {
    fontSize: 15,
    fontWeight: "500",
  },
  removeChip: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#8e8e93",
    justifyContent: "center",
    alignItems: "center",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    color: "#fff",
    fontWeight: "600",
  },
  loader: {
    marginVertical: 40,
  },
  searchResults: {
    borderRadius: 12,
    overflow: "hidden",
  },
  searchResultItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 12,
  },
  searchResultInfo: {
    flex: 1,
  },
  searchResultName: {
    fontSize: 16,
    fontWeight: "500",
  },
  searchResultPhone: {
    fontSize: 14,
    marginTop: 2,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#007aff",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  emptyText: {
    fontSize: 15,
    textAlign: "center",
  },
  // Segments
  segmentList: {
    gap: 10,
  },
  segmentItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    gap: 14,
  },
  segmentItemSelected: {
    borderWidth: 2,
    borderColor: "#007aff",
  },
  segmentIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  segmentInfo: {
    flex: 1,
  },
  segmentName: {
    fontSize: 16,
    fontWeight: "500",
  },
  segmentCount: {
    fontSize: 14,
    marginTop: 2,
  },
  // Filters
  filterCard: {
    borderRadius: 12,
    padding: 16,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  filterChipActive: {
    backgroundColor: "#007aff",
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: "500",
    textTransform: "capitalize",
  },
  recipientCounter: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    borderRadius: 12,
    gap: 16,
  },
  recipientCountNumber: {
    fontSize: 28,
    fontWeight: "700",
  },
  recipientCountLabel: {
    fontSize: 14,
  },
  // Step 2: Message
  recipientSummary: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    gap: 8,
  },
  recipientSummaryLabel: {
    fontSize: 15,
  },
  recipientSummaryText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  editLink: {
    fontSize: 15,
    color: "#007aff",
    fontWeight: "500",
  },
  messageCard: {
    borderRadius: 12,
    padding: 16,
  },
  mergeFieldsContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    gap: 10,
  },
  mergeLabel: {
    fontSize: 13,
  },
  mergeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 8,
  },
  mergeButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  messageInput: {
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    minHeight: 140,
    textAlignVertical: "top",
  },
  charCountRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  charCountBadges: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  charCountText: {
    fontSize: 13,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "500",
  },
  attachButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    marginTop: 16,
    gap: 8,
  },
  attachButtonText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#007aff",
  },
  attachmentList: {
    marginTop: 12,
  },
  attachmentThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
    marginRight: 10,
    position: "relative",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
  },
  thumbFile: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  removeAttachment: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#ef4444",
    justifyContent: "center",
    alignItems: "center",
  },
  // Schedule
  scheduleCard: {
    borderRadius: 12,
    padding: 16,
  },
  scheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  scheduleHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  scheduleTitle: {
    fontSize: 16,
    fontWeight: "500",
  },
  scheduleOptions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  schedulePickerButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 10,
    gap: 10,
  },
  schedulePickerText: {
    fontSize: 15,
    fontWeight: "500",
  },
  // Step 3: Preview
  previewContent: {
    paddingBottom: 40,
  },
  previewSection: {
    gap: 12,
  },
  previewSectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  previewPhone: {
    borderRadius: 20,
    overflow: "hidden",
  },
  previewPhoneHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(128,128,128,0.2)",
  },
  previewPhoneHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  previewPhoneAvatar: {
    marginLeft: 4,
  },
  previewPhoneName: {
    fontSize: 16,
    fontWeight: "600",
  },
  previewMessages: {
    padding: 16,
    minHeight: 200,
  },
  previewMessageRow: {
    alignItems: "flex-end",
    gap: 6,
  },
  previewBubble: {
    maxWidth: "85%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 4,
  },
  previewBubbleText: {
    color: "#fff",
    fontSize: 16,
    lineHeight: 22,
  },
  previewTimestamp: {
    fontSize: 12,
    marginRight: 4,
  },
  previewAttachments: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  previewAttachmentImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  previewAttachmentFile: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewAttachmentMore: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewAttachmentMoreText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  // Summary
  summaryCard: {
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 15,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: "600",
  },
  // Footer
  footer: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#007aff",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  nextButtonText: {
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  sendButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#22c55e",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 10,
  },
  scheduleButton: {
    backgroundColor: "#f59e0b",
  },
  sendButtonText: {
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  buttonDisabled: {
    backgroundColor: "#8e8e93",
  },
  // Templates Row
  templatesRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 12,
  },
  templatesButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  templatesButtonText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#007aff",
  },
  saveTemplateButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(34, 197, 94, 0.1)",
    borderRadius: 8,
  },
  saveTemplateButtonText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#22c55e",
  },
  // Templates Modal
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  modalCloseButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    marginRight: -12,
  },
  templatesEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 12,
  },
  templatesEmptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 8,
  },
  templatesEmptyText: {
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },
  templatesList: {
    padding: 16,
  },
  templateItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
  },
  templateContent: {
    flex: 1,
    gap: 4,
  },
  templateName: {
    fontSize: 16,
    fontWeight: "600",
  },
  templatePreview: {
    fontSize: 14,
    lineHeight: 20,
  },
  templateMeta: {
    fontSize: 12,
    marginTop: 4,
  },
  templateDeleteButton: {
    padding: 8,
    marginRight: -8,
    marginTop: -4,
  },
  // Save Template Modal
  saveTemplateOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  saveTemplateModal: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 16,
    padding: 20,
  },
  saveTemplateTitle: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
  },
  saveTemplateSubtitle: {
    fontSize: 14,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 16,
  },
  saveTemplateInput: {
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    marginBottom: 16,
  },
  saveTemplateActions: {
    flexDirection: "row",
    gap: 12,
  },
  saveTemplateCancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: "rgba(128,128,128,0.15)",
    alignItems: "center",
  },
  saveTemplateCancelText: {
    fontSize: 16,
    fontWeight: "500",
  },
  saveTemplateSaveButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: "#22c55e",
    alignItems: "center",
  },
  saveTemplateSaveText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
  // Survey Mode Styles
  messageTypeToggle: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 12,
    gap: 4,
  },
  messageTypeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
  },
  messageTypeOptionActive: {
    backgroundColor: "#007aff",
  },
  messageTypeOptionSurvey: {
    backgroundColor: "#8b5cf6",
  },
  messageTypeOptionText: {
    fontSize: 14,
    fontWeight: "600",
  },
  surveyModeCard: {
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  surveyModeHeader: {
    alignItems: "center",
    marginBottom: 16,
  },
  surveyModeTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 10,
  },
  surveyModeDescription: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 12,
  },
  surveyFeatureList: {
    alignSelf: "flex-start",
    gap: 6,
    marginBottom: 16,
  },
  surveyFeatureItem: {
    fontSize: 14,
  },
  surveyModeNote: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 10,
    gap: 8,
    alignSelf: "stretch",
  },
  surveyModeNoteText: {
    fontSize: 13,
    flex: 1,
  },
  // Survey Preview Styles
  surveyPreviewCard: {
    borderRadius: 16,
    padding: 20,
  },
  surveyPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
  },
  surveyPreviewHeaderText: {
    flex: 1,
  },
  surveyPreviewTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  surveyPreviewSubtitle: {
    fontSize: 14,
    marginTop: 2,
  },
  surveyPreviewSample: {
    gap: 8,
  },
  surveyPreviewSampleLabel: {
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  surveyPreviewBubble: {
    padding: 14,
    borderRadius: 16,
    borderBottomRightRadius: 4,
  },
  surveyPreviewBubbleText: {
    color: "#fff",
    fontSize: 15,
    lineHeight: 22,
  },
  surveySendButton: {
    backgroundColor: "#8b5cf6",
  },
});
