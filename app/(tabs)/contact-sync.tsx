import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  Alert,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Contacts from "expo-contacts";
import {
  ChevronLeft,
  Search,
  Users,
  UserPlus,
  UserCheck,
  RefreshCw,
  Check,
  X,
  Phone,
  Mail,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Merge,
  Download,
} from "lucide-react-native";
import { useTheme } from "@/hooks/useTheme";
import { useAuthStore } from "@/stores/auth-store";
import { supabase } from "@/lib/supabase/client";
import { Person } from "@/types/database";

type SyncStatus = "new" | "update" | "skip";

interface DeviceContact {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  imageUri: string | null;
  imageBase64: string | null;
  syncStatus: SyncStatus;
  matchedPerson: Person | null;
  selected: boolean;
}

type Step = "permission" | "loading" | "select" | "processing" | "complete";

export default function ContactSyncScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { profile } = useAuthStore();

  const [step, setStep] = useState<Step>("permission");
  const [contacts, setContacts] = useState<DeviceContact[]>([]);
  const [existingPeople, setExistingPeople] = useState<Person[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "new" | "update">("all");
  const [syncMode, setSyncMode] = useState<"both" | "new_only" | "update_only">("both");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [importResults, setImportResults] = useState({ created: 0, updated: 0, skipped: 0, failed: 0 });

  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
    header: { backgroundColor: isDark ? "#1c1c1e" : "#fff", borderBottomColor: isDark ? "#38383a" : "#e5e5ea" },
    card: { backgroundColor: isDark ? "#1c1c1e" : "#fff", borderColor: isDark ? "#38383a" : "#e2e8f0" },
    text: { color: colors.text },
    textSecondary: { color: colors.textSecondary },
    searchInput: { backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea", color: colors.text },
    filterButton: { backgroundColor: isDark ? "#2c2c2e" : "#e5e5ea" },
    filterButtonActive: { backgroundColor: colors.tint },
  }), [colors, isDark]);

  // Request permission and load contacts
  const requestPermissionAndLoad = async () => {
    setStep("loading");

    const { status } = await Contacts.requestPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Required",
        "Please allow access to your contacts to sync them with DonorAlly.",
        [{ text: "OK", onPress: () => router.back() }]
      );
      return;
    }

    // Load existing people from database
    const { data: people } = await supabase
      .from("people")
      .select("*")
      .is("archived_at", null);

    setExistingPeople(people || []);

    // Load device contacts
    const { data } = await Contacts.getContactsAsync({
      fields: [
        Contacts.Fields.FirstName,
        Contacts.Fields.LastName,
        Contacts.Fields.PhoneNumbers,
        Contacts.Fields.Emails,
        Contacts.Fields.Addresses,
        Contacts.Fields.Image,
        Contacts.Fields.ImageAvailable,
      ],
    });

    // Process and match contacts
    const processedContacts: DeviceContact[] = [];

    for (const contact of data) {
      if (!contact.firstName && !contact.lastName) continue;

      const firstName = contact.firstName || "";
      const lastName = contact.lastName || "";
      const phone = contact.phoneNumbers?.[0]?.number || null;
      const email = contact.emails?.[0]?.email || null;
      const address = contact.addresses?.[0];
      const city = address?.city || null;
      const state = address?.region || null;

      // Get image if available
      let imageUri: string | null = null;
      let imageBase64: string | null = null;
      if (contact.imageAvailable && contact.image) {
        imageUri = contact.image.uri || null;
        imageBase64 = contact.image.base64 || null;
      }

      // Find matching person in database
      const matchedPerson = findMatchingPerson(
        { firstName, lastName, phone, email },
        people || []
      );

      let syncStatus: SyncStatus = "new";
      if (matchedPerson) {
        // Check if there's data to update
        const hasUpdates = checkForUpdates(matchedPerson, { phone, email, city, state, imageUri });
        syncStatus = hasUpdates ? "update" : "skip";
      }

      processedContacts.push({
        id: contact.id || `${firstName}-${lastName}-${Math.random()}`,
        firstName,
        lastName,
        phone: normalizePhone(phone),
        email: email?.toLowerCase() || null,
        city,
        state,
        imageUri,
        imageBase64,
        syncStatus,
        matchedPerson,
        selected: syncStatus !== "skip",
      });
    }

    // Sort: new first, then updates, then skips
    processedContacts.sort((a, b) => {
      const order = { new: 0, update: 1, skip: 2 };
      return order[a.syncStatus] - order[b.syncStatus];
    });

    setContacts(processedContacts);
    setStep("select");
  };

  const normalizePhone = (phone: string | null): string | null => {
    if (!phone) return null;
    // Remove all non-numeric characters except +
    return phone.replace(/[^\d+]/g, "");
  };

  const findMatchingPerson = (
    contact: { firstName: string; lastName: string; phone: string | null; email: string | null },
    people: Person[]
  ): Person | null => {
    const normalizedPhone = normalizePhone(contact.phone);
    const normalizedEmail = contact.email?.toLowerCase();

    // Match by phone
    if (normalizedPhone) {
      const phoneMatch = people.find(p => {
        const pPhone = normalizePhone(p.phone);
        return pPhone && (
          pPhone === normalizedPhone ||
          pPhone.endsWith(normalizedPhone.slice(-10)) ||
          normalizedPhone.endsWith(pPhone.slice(-10))
        );
      });
      if (phoneMatch) return phoneMatch;
    }

    // Match by email
    if (normalizedEmail) {
      const emailMatch = people.find(p => p.email?.toLowerCase() === normalizedEmail);
      if (emailMatch) return emailMatch;
    }

    // Match by name (exact)
    const nameMatch = people.find(p =>
      p.first_name.toLowerCase() === contact.firstName.toLowerCase() &&
      (p.last_name || "").toLowerCase() === contact.lastName.toLowerCase()
    );
    if (nameMatch) return nameMatch;

    return null;
  };

  const checkForUpdates = (
    person: Person,
    contact: { phone: string | null; email: string | null; city: string | null; state: string | null; imageUri: string | null }
  ): boolean => {
    // Check if contact has data that's different from person (can update existing data)
    if (contact.phone && contact.phone !== normalizePhone(person.phone)) return true;
    if (contact.email && contact.email.toLowerCase() !== person.email?.toLowerCase()) return true;
    if (contact.city && contact.city !== person.city) return true;
    if (contact.state && contact.state !== person.state) return true;
    if (contact.imageUri && !person.profile_image_url) return true;
    return false;
  };

  const toggleContactSelection = (contactId: string) => {
    setContacts(prev => prev.map(c =>
      c.id === contactId ? { ...c, selected: !c.selected } : c
    ));
  };

  // Check if a contact should be selectable based on current sync mode
  const isSelectableForMode = useCallback((contact: DeviceContact): boolean => {
    if (syncMode === "new_only") {
      return contact.syncStatus === "new";
    } else if (syncMode === "update_only") {
      return contact.syncStatus === "update";
    }
    return contact.syncStatus !== "skip"; // "both" mode
  }, [syncMode]);

  const selectAll = () => {
    setContacts(prev => prev.map(c => ({
      ...c,
      selected: isSelectableForMode(c)
    })));
  };

  const deselectAll = () => {
    setContacts(prev => prev.map(c => ({ ...c, selected: false })));
  };

  // Update selections when sync mode changes
  const handleSyncModeChange = (newMode: "both" | "new_only" | "update_only") => {
    setSyncMode(newMode);
    // Auto-select appropriate contacts based on new mode
    setContacts(prev => prev.map(c => {
      if (newMode === "new_only") {
        return { ...c, selected: c.syncStatus === "new" };
      } else if (newMode === "update_only") {
        return { ...c, selected: c.syncStatus === "update" };
      }
      // "both" mode - select all non-skip
      return { ...c, selected: c.syncStatus !== "skip" };
    }));
  };

  const filteredContacts = useMemo(() => {
    let result = contacts;

    // Apply filter
    if (filter === "new") {
      result = result.filter(c => c.syncStatus === "new");
    } else if (filter === "update") {
      result = result.filter(c => c.syncStatus === "update");
    }

    // Apply search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(c =>
        c.firstName.toLowerCase().includes(query) ||
        c.lastName.toLowerCase().includes(query) ||
        c.email?.toLowerCase().includes(query) ||
        c.phone?.includes(query)
      );
    }

    return result;
  }, [contacts, filter, searchQuery]);

  const selectedCount = contacts.filter(c => c.selected).length;
  const newCount = contacts.filter(c => c.syncStatus === "new").length;
  const updateCount = contacts.filter(c => c.syncStatus === "update").length;

  const processSync = async () => {
    const selectedContacts = contacts.filter(c => c.selected);
    if (selectedContacts.length === 0) {
      Alert.alert("No Contacts Selected", "Please select at least one contact to sync.");
      return;
    }

    setStep("processing");
    setIsProcessing(true);
    setTotalToProcess(selectedContacts.length);
    setProcessedCount(0);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      Alert.alert("Error", "Not authenticated");
      setStep("select");
      return;
    }

    const { data: userProfile } = await supabase
      .from("profiles")
      .select("organization_id")
      .eq("id", user.id)
      .single();

    if (!userProfile?.organization_id) {
      Alert.alert("Error", "No organization found");
      setStep("select");
      return;
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    for (const contact of selectedContacts) {
      try {
        if (contact.syncStatus === "new") {
          // Create new person
          const { error } = await supabase.from("people").insert({
            organization_id: userProfile.organization_id,
            owner_user_id: user.id,
            first_name: contact.firstName,
            last_name: contact.lastName || null,
            phone: contact.phone,
            email: contact.email,
            city: contact.city,
            state: contact.state,
            person_type: "prospect",
            prospect_status: "new",
          });

          if (error) throw error;
          created++;
        } else if (contact.syncStatus === "update" && contact.matchedPerson) {
          // Update existing person - sync all available data from phone contact
          const updates: Partial<Person> = {};

          // Sync phone if contact has it and it's different
          if (contact.phone && contact.phone !== contact.matchedPerson.phone) {
            updates.phone = contact.phone;
          }
          // Sync email if contact has it and it's different
          if (contact.email && contact.email !== contact.matchedPerson.email) {
            updates.email = contact.email;
          }
          // Sync city if contact has it and it's different
          if (contact.city && contact.city !== contact.matchedPerson.city) {
            updates.city = contact.city;
          }
          // Sync state if contact has it and it's different
          if (contact.state && contact.state !== contact.matchedPerson.state) {
            updates.state = contact.state;
          }

          console.log(`[Sync] Contact: ${contact.firstName} ${contact.lastName}`);
          console.log(`[Sync] Matched to: ${contact.matchedPerson.first_name} ${contact.matchedPerson.last_name}`);
          console.log(`[Sync] Contact has: phone=${contact.phone}, email=${contact.email}, city=${contact.city}, state=${contact.state}`);
          console.log(`[Sync] Person has: phone=${contact.matchedPerson.phone}, email=${contact.matchedPerson.email}, city=${contact.matchedPerson.city}, state=${contact.matchedPerson.state}`);
          console.log(`[Sync] Updates to apply:`, updates);

          if (Object.keys(updates).length > 0) {
            const { error } = await supabase
              .from("people")
              .update(updates)
              .eq("id", contact.matchedPerson.id);

            if (error) throw error;
            updated++;
            console.log(`[Sync] Updated successfully!`);
          } else {
            // Data is already identical
            skipped++;
            console.log(`[Sync] Skipped - data already matches`);
          }
        } else if (contact.syncStatus === "skip") {
          skipped++;
        }
      } catch (error) {
        console.error("Error syncing contact:", error);
        failed++;
      }

      setProcessedCount(prev => prev + 1);
    }

    setImportResults({ created, updated, skipped, failed });
    setIsProcessing(false);
    setStep("complete");
  };

  const renderPermissionStep = () => (
    <View style={styles.centeredContent}>
      <View style={[styles.iconCircle, { backgroundColor: `${colors.tint}15` }]}>
        <Users size={48} color={colors.tint} strokeWidth={1.5} />
      </View>
      <Text style={[styles.subtitle, themedStyles.textSecondary]}>
        Import contacts from your phone to quickly add prospects or update existing supporter information.
      </Text>
      <View style={styles.featureList}>
        <View style={styles.featureItem}>
          <UserPlus size={20} color="#22c55e" strokeWidth={2} />
          <Text style={[styles.featureText, themedStyles.text]}>Add new prospects from your contacts</Text>
        </View>
        <View style={styles.featureItem}>
          <RefreshCw size={20} color="#3b82f6" strokeWidth={2} />
          <Text style={[styles.featureText, themedStyles.text]}>Update missing info for existing contacts</Text>
        </View>
        <View style={styles.featureItem}>
          <Merge size={20} color="#8b5cf6" strokeWidth={2} />
          <Text style={[styles.featureText, themedStyles.text]}>Smart matching to avoid duplicates</Text>
        </View>
      </View>
      <TouchableOpacity
        style={[styles.primaryButton, { backgroundColor: colors.tint }]}
        onPress={requestPermissionAndLoad}
      >
        <Text style={styles.primaryButtonText}>Grant Access & Continue</Text>
      </TouchableOpacity>
    </View>
  );

  const renderLoadingStep = () => (
    <View style={styles.centeredContent}>
      <ActivityIndicator size="large" color={colors.tint} />
      <Text style={[styles.loadingText, themedStyles.text]}>Loading your contacts...</Text>
      <Text style={[styles.loadingSubtext, themedStyles.textSecondary]}>
        This may take a moment for large contact lists
      </Text>
    </View>
  );

  const renderContactItem = ({ item }: { item: DeviceContact }) => {
    const statusConfig = {
      new: { icon: UserPlus, color: "#22c55e", label: "New" },
      update: { icon: RefreshCw, color: "#3b82f6", label: "Update" },
      skip: { icon: UserCheck, color: "#6b7280", label: "Up to date" },
    };

    const config = statusConfig[item.syncStatus];
    const StatusIcon = config.icon;

    return (
      <TouchableOpacity
        style={[
          styles.contactItem,
          themedStyles.card,
          item.selected && { borderColor: colors.tint, borderWidth: 2 },
        ]}
        onPress={() => toggleContactSelection(item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.contactCheckbox}>
          {item.selected ? (
            <View style={[styles.checkboxChecked, { backgroundColor: colors.tint }]}>
              <Check size={14} color="#fff" strokeWidth={3} />
            </View>
          ) : (
            <View style={[styles.checkboxUnchecked, { borderColor: isDark ? "#48484a" : "#d1d5db" }]} />
          )}
        </View>

        <View style={styles.contactAvatar}>
          {item.imageUri ? (
            <Image source={{ uri: item.imageUri }} style={styles.avatarImage} />
          ) : (
            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.avatarAccent }]}>
              <Text style={[styles.avatarText, { color: colors.avatarAccentText }]}>
                {item.firstName[0]}{item.lastName?.[0] || ""}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.contactInfo}>
          <Text style={[styles.contactName, themedStyles.text]} numberOfLines={1}>
            {item.firstName} {item.lastName}
          </Text>
          <View style={styles.contactMeta}>
            {item.phone && (
              <View style={styles.metaItem}>
                <Phone size={12} color={colors.textTertiary} strokeWidth={2} />
                <Text style={[styles.metaText, themedStyles.textSecondary]} numberOfLines={1}>
                  {item.phone}
                </Text>
              </View>
            )}
            {item.email && (
              <View style={styles.metaItem}>
                <Mail size={12} color={colors.textTertiary} strokeWidth={2} />
                <Text style={[styles.metaText, themedStyles.textSecondary]} numberOfLines={1}>
                  {item.email}
                </Text>
              </View>
            )}
          </View>
          {item.matchedPerson && (
            <Text style={[styles.matchText, { color: config.color }]}>
              Matches: {item.matchedPerson.first_name} {item.matchedPerson.last_name}
            </Text>
          )}
        </View>

        <View style={[styles.statusBadge, { backgroundColor: `${config.color}15` }]}>
          <StatusIcon size={12} color={config.color} strokeWidth={2} />
          <Text style={[styles.statusText, { color: config.color }]}>{config.label}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSelectStep = () => (
    <View style={styles.selectContainer}>
      {/* Sync Mode Selector */}
      <View style={styles.syncModeSection}>
        <Text style={[styles.syncModeLabel, themedStyles.textSecondary]}>What would you like to do?</Text>
        <View style={[styles.syncModeContainer, { backgroundColor: isDark ? "#1c1c1e" : "#fff", borderColor: isDark ? "#38383a" : "#e2e8f0" }]}>
          <TouchableOpacity
            style={[
              styles.syncModeOption,
              syncMode === "both" && [styles.syncModeOptionActive, { backgroundColor: `${colors.tint}15`, borderColor: colors.tint }],
            ]}
            onPress={() => handleSyncModeChange("both")}
          >
            <View style={[styles.syncModeIconContainer, { backgroundColor: syncMode === "both" ? `${colors.tint}20` : isDark ? "#2c2c2e" : "#f3f4f6" }]}>
              <Merge size={18} color={syncMode === "both" ? colors.tint : colors.textSecondary} strokeWidth={2} />
            </View>
            <View style={styles.syncModeTextContainer}>
              <Text style={[styles.syncModeTitle, { color: syncMode === "both" ? colors.tint : colors.text }]}>Both</Text>
              <Text style={[styles.syncModeDescription, themedStyles.textSecondary]}>Import new & update existing</Text>
            </View>
            {syncMode === "both" && (
              <Check size={18} color={colors.tint} strokeWidth={2.5} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.syncModeOption,
              syncMode === "new_only" && [styles.syncModeOptionActive, { backgroundColor: "#22c55e15", borderColor: "#22c55e" }],
            ]}
            onPress={() => handleSyncModeChange("new_only")}
          >
            <View style={[styles.syncModeIconContainer, { backgroundColor: syncMode === "new_only" ? "#22c55e20" : isDark ? "#2c2c2e" : "#f3f4f6" }]}>
              <UserPlus size={18} color={syncMode === "new_only" ? "#22c55e" : colors.textSecondary} strokeWidth={2} />
            </View>
            <View style={styles.syncModeTextContainer}>
              <Text style={[styles.syncModeTitle, { color: syncMode === "new_only" ? "#22c55e" : colors.text }]}>Import New Only</Text>
              <Text style={[styles.syncModeDescription, themedStyles.textSecondary]}>Add new contacts only</Text>
            </View>
            {syncMode === "new_only" && (
              <Check size={18} color="#22c55e" strokeWidth={2.5} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.syncModeOption,
              styles.syncModeOptionLast,
              syncMode === "update_only" && [styles.syncModeOptionActive, { backgroundColor: "#3b82f615", borderColor: "#3b82f6" }],
            ]}
            onPress={() => handleSyncModeChange("update_only")}
          >
            <View style={[styles.syncModeIconContainer, { backgroundColor: syncMode === "update_only" ? "#3b82f620" : isDark ? "#2c2c2e" : "#f3f4f6" }]}>
              <RefreshCw size={18} color={syncMode === "update_only" ? "#3b82f6" : colors.textSecondary} strokeWidth={2} />
            </View>
            <View style={styles.syncModeTextContainer}>
              <Text style={[styles.syncModeTitle, { color: syncMode === "update_only" ? "#3b82f6" : colors.text }]}>Update Existing Only</Text>
              <Text style={[styles.syncModeDescription, themedStyles.textSecondary]}>Fill in missing info only</Text>
            </View>
            {syncMode === "update_only" && (
              <Check size={18} color="#3b82f6" strokeWidth={2.5} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Search and Filter */}
      <View style={styles.searchSection}>
        <View style={[styles.searchBar, themedStyles.searchInput]}>
          <Search size={18} color={colors.textTertiary} strokeWidth={2} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search contacts..."
            placeholderTextColor={colors.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={18} color={colors.textTertiary} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filter Pills */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[
            styles.filterPill,
            themedStyles.filterButton,
            filter === "all" && themedStyles.filterButtonActive,
          ]}
          onPress={() => setFilter("all")}
        >
          <Text style={[
            styles.filterPillText,
            { color: filter === "all" ? "#fff" : colors.textSecondary }
          ]}>
            All ({contacts.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterPill,
            themedStyles.filterButton,
            filter === "new" && themedStyles.filterButtonActive,
          ]}
          onPress={() => setFilter("new")}
        >
          <Text style={[
            styles.filterPillText,
            { color: filter === "new" ? "#fff" : colors.textSecondary }
          ]}>
            New ({newCount})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterPill,
            themedStyles.filterButton,
            filter === "update" && themedStyles.filterButtonActive,
          ]}
          onPress={() => setFilter("update")}
        >
          <Text style={[
            styles.filterPillText,
            { color: filter === "update" ? "#fff" : colors.textSecondary }
          ]}>
            Updates ({updateCount})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Selection Actions */}
      <View style={styles.selectionBar}>
        <Text style={[styles.selectionText, themedStyles.textSecondary]}>
          {selectedCount} selected
        </Text>
        <View style={styles.selectionActions}>
          <TouchableOpacity onPress={selectAll}>
            <Text style={[styles.selectionAction, { color: colors.tint }]}>Select All</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={deselectAll}>
            <Text style={[styles.selectionAction, { color: colors.tint }]}>Deselect All</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Contact List */}
      <FlatList
        data={filteredContacts}
        renderItem={renderContactItem}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyList}>
            <Users size={48} color={colors.textTertiary} strokeWidth={1.5} />
            <Text style={[styles.emptyText, themedStyles.textSecondary]}>
              {searchQuery ? "No contacts match your search" : "No contacts found"}
            </Text>
          </View>
        }
      />

      {/* Bottom Action Bar */}
      <View style={[styles.bottomBar, themedStyles.card]}>
        <View style={styles.bottomBarInfo}>
          <Text style={[styles.bottomBarTitle, themedStyles.text]}>
            {selectedCount} contacts to sync
          </Text>
          <Text style={[styles.bottomBarSubtitle, themedStyles.textSecondary]}>
            {syncMode === "new_only" ? (
              `${contacts.filter(c => c.selected && c.syncStatus === "new").length} new contacts to import`
            ) : syncMode === "update_only" ? (
              `${contacts.filter(c => c.selected && c.syncStatus === "update").length} contacts to update`
            ) : (
              `${contacts.filter(c => c.selected && c.syncStatus === "new").length} new, ${contacts.filter(c => c.selected && c.syncStatus === "update").length} updates`
            )}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.syncButton,
            { backgroundColor: selectedCount > 0 ? (syncMode === "new_only" ? "#22c55e" : syncMode === "update_only" ? "#3b82f6" : colors.tint) : isDark ? "#38383a" : "#d1d5db" },
          ]}
          onPress={processSync}
          disabled={selectedCount === 0}
        >
          {syncMode === "new_only" ? (
            <UserPlus size={18} color="#fff" strokeWidth={2} />
          ) : syncMode === "update_only" ? (
            <RefreshCw size={18} color="#fff" strokeWidth={2} />
          ) : (
            <Download size={18} color="#fff" strokeWidth={2} />
          )}
          <Text style={styles.syncButtonText}>
            {syncMode === "new_only" ? "Import" : syncMode === "update_only" ? "Update" : "Sync Now"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderProcessingStep = () => (
    <View style={styles.centeredContent}>
      <ActivityIndicator size="large" color={colors.tint} />
      <Text style={[styles.title, themedStyles.text]}>Syncing Contacts...</Text>
      <Text style={[styles.subtitle, themedStyles.textSecondary]}>
        {processedCount} of {totalToProcess} processed
      </Text>
      <View style={styles.progressBarContainer}>
        <View
          style={[
            styles.progressBar,
            { backgroundColor: colors.tint, width: `${(processedCount / totalToProcess) * 100}%` },
          ]}
        />
      </View>
    </View>
  );

  const renderCompleteStep = () => {
    const hasNoChanges = importResults.created === 0 && importResults.updated === 0 && importResults.failed === 0;

    return (
    <View style={styles.centeredContent}>
      <View style={[styles.iconCircle, { backgroundColor: hasNoChanges ? "#f59e0b15" : "#22c55e15" }]}>
        <CheckCircle2 size={48} color={hasNoChanges ? "#f59e0b" : "#22c55e"} strokeWidth={1.5} />
      </View>
      <Text style={[styles.title, themedStyles.text]}>
        {hasNoChanges ? "Nothing to Update" : "Sync Complete!"}
      </Text>
      {hasNoChanges && (
        <Text style={[styles.subtitle, themedStyles.textSecondary, { marginBottom: 24 }]}>
          Your phone contacts don't have any new information (like city or email) that's missing from your existing people.
        </Text>
      )}
      <View style={styles.resultsContainer}>
        {importResults.created > 0 && (
          <View style={styles.resultRow}>
            <View style={[styles.resultIcon, { backgroundColor: "#22c55e15" }]}>
              <UserPlus size={18} color="#22c55e" strokeWidth={2} />
            </View>
            <Text style={[styles.resultText, themedStyles.text]}>
              {importResults.created} new contacts added
            </Text>
          </View>
        )}
        {importResults.updated > 0 && (
          <View style={styles.resultRow}>
            <View style={[styles.resultIcon, { backgroundColor: "#3b82f615" }]}>
              <RefreshCw size={18} color="#3b82f6" strokeWidth={2} />
            </View>
            <Text style={[styles.resultText, themedStyles.text]}>
              {importResults.updated} contacts updated
            </Text>
          </View>
        )}
        {importResults.skipped > 0 && (
          <View style={styles.resultRow}>
            <View style={[styles.resultIcon, { backgroundColor: "#f59e0b15" }]}>
              <UserCheck size={18} color="#f59e0b" strokeWidth={2} />
            </View>
            <Text style={[styles.resultText, themedStyles.text]}>
              {importResults.skipped} already up to date
            </Text>
          </View>
        )}
        {importResults.failed > 0 && (
          <View style={styles.resultRow}>
            <View style={[styles.resultIcon, { backgroundColor: "#ef444415" }]}>
              <AlertCircle size={18} color="#ef4444" strokeWidth={2} />
            </View>
            <Text style={[styles.resultText, themedStyles.text]}>
              {importResults.failed} failed to sync
            </Text>
          </View>
        )}
      </View>
      <TouchableOpacity
        style={[styles.primaryButton, { backgroundColor: colors.tint }]}
        onPress={() => {
          // Reset state and go back to selection screen
          setImportResults({ created: 0, updated: 0, skipped: 0, failed: 0 });
          setProcessedCount(0);
          setTotalToProcess(0);
          // Re-load contacts to get fresh data
          requestPermissionAndLoad();
        }}
      >
        <Text style={styles.primaryButtonText}>Sync Again</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.secondaryButton, { borderColor: colors.tint }]}
        onPress={() => router.back()}
      >
        <Text style={[styles.secondaryButtonText, { color: colors.tint }]}>Go Back</Text>
      </TouchableOpacity>
    </View>
  );
  };

  return (
    <SafeAreaView style={[styles.container, themedStyles.container]} edges={["top"]}>
      {/* Header */}
      <View style={[styles.header, themedStyles.header]}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <ChevronLeft size={28} color={colors.tint} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, themedStyles.text]}>Sync Contacts</Text>
        <View style={styles.headerRight} />
      </View>

      {step === "permission" && renderPermissionStep()}
      {step === "loading" && renderLoadingStep()}
      {step === "select" && renderSelectStep()}
      {step === "processing" && renderProcessingStep()}
      {step === "complete" && renderCompleteStep()}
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
    paddingVertical: 12,
    borderBottomWidth: 0.5,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "600",
  },
  headerRight: {
    width: 36,
  },
  centeredContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },
  featureList: {
    gap: 16,
    marginBottom: 40,
    width: "100%",
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureText: {
    fontSize: 15,
    flex: 1,
  },
  primaryButton: {
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: "100%",
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  secondaryButton: {
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 12,
    width: "100%",
    marginTop: 12,
    borderWidth: 1.5,
  },
  secondaryButtonText: {
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  loadingText: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 20,
  },
  loadingSubtext: {
    fontSize: 14,
    marginTop: 8,
  },
  selectContainer: {
    flex: 1,
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  filterPillText: {
    fontSize: 14,
    fontWeight: "500",
  },
  selectionBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  selectionText: {
    fontSize: 14,
  },
  selectionActions: {
    flexDirection: "row",
    gap: 16,
  },
  selectionAction: {
    fontSize: 14,
    fontWeight: "500",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    gap: 12,
  },
  contactCheckbox: {
    width: 24,
  },
  checkboxChecked: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxUnchecked: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
  },
  contactAvatar: {
    width: 44,
    height: 44,
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "600",
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 4,
  },
  contactMeta: {
    gap: 4,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
  },
  matchText: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "500",
  },
  emptyList: {
    alignItems: "center",
    paddingVertical: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 15,
    textAlign: "center",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 32,
    borderTopWidth: 1,
  },
  bottomBarInfo: {
    flex: 1,
  },
  bottomBarTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  bottomBarSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  syncButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    gap: 8,
  },
  syncButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  progressBarContainer: {
    width: "100%",
    height: 8,
    backgroundColor: "#e5e5ea",
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 20,
  },
  progressBar: {
    height: "100%",
    borderRadius: 4,
  },
  resultsContainer: {
    gap: 16,
    marginBottom: 40,
    width: "100%",
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  resultText: {
    fontSize: 16,
  },
  // Sync Mode Selector
  syncModeSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  syncModeLabel: {
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 10,
  },
  syncModeContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  syncModeOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: "rgba(128, 128, 128, 0.2)",
    borderWidth: 2,
    borderColor: "transparent",
    marginHorizontal: -1,
    marginTop: -1,
  },
  syncModeOptionLast: {
    borderBottomWidth: 0,
  },
  syncModeOptionActive: {
    borderRadius: 10,
    margin: 2,
  },
  syncModeIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  syncModeTextContainer: {
    flex: 1,
  },
  syncModeTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 2,
  },
  syncModeDescription: {
    fontSize: 12,
  },
});
