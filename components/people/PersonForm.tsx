import React, { useState, forwardRef, useImperativeHandle, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Camera,
  X,
  User,
  Mail,
  Phone,
  MapPin,
  FileText,
  ChevronRight,
  Check,
} from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "@/lib/supabase/client";
import { Person, PersonType, ProspectStatus, SupporterStatus } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";

export interface PersonFormRef {
  open: (person?: Person) => void;
  close: () => void;
}

interface PersonFormProps {
  onSuccess?: (person: Person) => void;
}

const PROSPECT_STATUSES: { value: ProspectStatus; label: string; color: string }[] = [
  { value: "new", label: "New", color: "#94a3b8" },
  { value: "contacted", label: "Contacted", color: "#3b82f6" },
  { value: "follow_up_needed", label: "Follow Up", color: "#f97316" },
  { value: "meeting_scheduled", label: "Meeting Set", color: "#8b5cf6" },
  { value: "talked", label: "Talked", color: "#14b8a6" },
  { value: "asked", label: "Asked", color: "#6366f1" },
  { value: "decided_yes", label: "Yes", color: "#22c55e" },
  { value: "decided_no", label: "No", color: "#ef4444" },
];

const SUPPORTER_STATUSES: { value: SupporterStatus; label: string; color: string }[] = [
  { value: "active", label: "Active", color: "#22c55e" },
  { value: "late", label: "Late", color: "#f97316" },
  { value: "at_risk", label: "At Risk", color: "#ef4444" },
  { value: "cancelled", label: "Cancelled", color: "#6b7280" },
  { value: "one_time_only", label: "One-Time", color: "#3b82f6" },
  { value: "inactive", label: "Inactive", color: "#94a3b8" },
];

const PersonForm = forwardRef<PersonFormRef, PersonFormProps>(
  ({ onSuccess }, ref) => {
    const { colors, isDark } = useTheme();
    const [isVisible, setIsVisible] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [editingPerson, setEditingPerson] = useState<Person | null>(null);

    // Form fields
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [personType, setPersonType] = useState<PersonType>("prospect");
    const [prospectStatus, setProspectStatus] = useState<ProspectStatus>("new");
    const [supporterStatus, setSupporterStatus] = useState<SupporterStatus>("active");
    const [addressLine1, setAddressLine1] = useState("");
    const [addressLine2, setAddressLine2] = useState("");
    const [city, setCity] = useState("");
    const [state, setState] = useState("");
    const [zip, setZip] = useState("");
    const [notes, setNotes] = useState("");
    const [profileImageUri, setProfileImageUri] = useState<string | null>(null);
    const [isUploadingImage, setIsUploadingImage] = useState(false);

    // Themed styles
    const themedStyles = useMemo(() => ({
      container: { backgroundColor: isDark ? "#000" : "#f2f2f7" },
      header: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
      headerBorder: { borderBottomColor: isDark ? "#38383a" : "#e5e5ea" },
      title: { color: colors.text },
      section: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
      sectionTitle: { color: colors.textSecondary },
      inputContainer: { backgroundColor: isDark ? "#2c2c2e" : "#f2f2f7" },
      inputText: { color: colors.text },
      inputPlaceholder: isDark ? "#636366" : "#8e8e93",
      inputBorder: { borderColor: isDark ? "#38383a" : "#e5e5ea" },
      labelText: { color: colors.textSecondary },
      iconColor: colors.textTertiary,
    }), [colors, isDark]);

    useImperativeHandle(ref, () => ({
      open: (person?: Person) => {
        if (person) {
          setEditingPerson(person);
          setFirstName(person.first_name);
          setLastName(person.last_name || "");
          setEmail(person.email || "");
          setPhone(person.phone || "");
          setPersonType(person.person_type);
          setProspectStatus(person.prospect_status || "new");
          setSupporterStatus(person.supporter_status || "active");
          setAddressLine1(person.address_line1 || "");
          setAddressLine2(person.address_line2 || "");
          setCity(person.city || "");
          setState(person.state || "");
          setZip(person.zip || "");
          setNotes(person.notes || "");
          setProfileImageUri(person.profile_image_url || null);
        } else {
          resetForm();
        }
        setIsVisible(true);
      },
      close: () => {
        setIsVisible(false);
        resetForm();
      },
    }));

    const resetForm = () => {
      setEditingPerson(null);
      setFirstName("");
      setLastName("");
      setEmail("");
      setPhone("");
      setPersonType("prospect");
      setProspectStatus("new");
      setSupporterStatus("active");
      setAddressLine1("");
      setAddressLine2("");
      setCity("");
      setState("");
      setZip("");
      setNotes("");
      setProfileImageUri(null);
    };

    const pickImage = async () => {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Required",
          "Please allow access to your photo library to add a profile photo."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        setProfileImageUri(result.assets[0].uri);
      }
    };

    const uploadImage = async (uri: string, personId: string): Promise<string | null> => {
      try {
        setIsUploadingImage(true);

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;

        const { data: profile } = await supabase
          .from("profiles")
          .select("organization_id")
          .eq("id", user.id)
          .single();

        if (!profile?.organization_id) return null;

        const fileExt = uri.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${profile.organization_id}/${personId}.${fileExt}`;

        const response = await fetch(uri);
        const blob = await response.blob();
        const arrayBuffer = await new Response(blob).arrayBuffer();

        const { error: uploadError } = await supabase.storage
          .from("profile-images")
          .upload(filePath, arrayBuffer, {
            contentType: `image/${fileExt}`,
            upsert: true,
          });

        if (uploadError) {
          console.error("Upload error:", uploadError);
          return null;
        }

        const { data: { publicUrl } } = supabase.storage
          .from("profile-images")
          .getPublicUrl(filePath);

        return publicUrl;
      } catch (error) {
        console.error("Error uploading image:", error);
        return null;
      } finally {
        setIsUploadingImage(false);
      }
    };

    const handleSave = async () => {
      if (!firstName.trim()) {
        Alert.alert("Required", "First name is required");
        return;
      }

      setIsLoading(true);

      try {
        const personData: Record<string, unknown> = {
          first_name: firstName.trim(),
          last_name: lastName.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() || null,
          person_type: personType,
          prospect_status: personType === "prospect" ? prospectStatus : null,
          supporter_status: personType === "supporter" ? supporterStatus : null,
          address_line1: addressLine1.trim() || null,
          address_line2: addressLine2.trim() || null,
          city: city.trim() || null,
          state: state.trim() || null,
          zip: zip.trim() || null,
          notes: notes.trim() || null,
        };

        let result;

        if (editingPerson) {
          if (profileImageUri && !profileImageUri.startsWith("http")) {
            const imageUrl = await uploadImage(profileImageUri, editingPerson.id);
            if (imageUrl) {
              personData.profile_image_url = imageUrl;
            }
          } else if (!profileImageUri && editingPerson.profile_image_url) {
            personData.profile_image_url = null;
          }

          const { data, error } = await supabase
            .from("people")
            .update(personData)
            .eq("id", editingPerson.id)
            .select()
            .single();

          if (error) throw error;
          result = data;
        } else {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error("Not authenticated");

          const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

          if (!profile?.organization_id) throw new Error("No organization");

          const { data, error } = await supabase
            .from("people")
            .insert({
              ...personData,
              organization_id: profile.organization_id,
              owner_user_id: user.id,
            })
            .select()
            .single();

          if (error) throw error;
          result = data;

          if (profileImageUri) {
            const imageUrl = await uploadImage(profileImageUri, result.id);
            if (imageUrl) {
              const { data: updatedPerson, error: updateError } = await supabase
                .from("people")
                .update({ profile_image_url: imageUrl })
                .eq("id", result.id)
                .select()
                .single();

              if (!updateError && updatedPerson) {
                result = updatedPerson;
              }
            }
          }
        }

        setIsVisible(false);
        resetForm();
        onSuccess?.(result);
      } catch (error) {
        console.error("Error saving person:", error);
        Alert.alert(
          "Error",
          error instanceof Error ? error.message : "Failed to save contact"
        );
      } finally {
        setIsLoading(false);
      }
    };

    const currentStatuses = personType === "prospect" ? PROSPECT_STATUSES : SUPPORTER_STATUSES;
    const currentStatus = personType === "prospect" ? prospectStatus : supporterStatus;

    return (
      <Modal
        visible={isVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setIsVisible(false)}
      >
        <SafeAreaView style={[styles.container, themedStyles.container]}>
          <KeyboardAvoidingView
            style={styles.keyboardView}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            {/* Header */}
            <View style={[styles.header, themedStyles.header, themedStyles.headerBorder]}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => setIsVisible(false)}
              >
                <Text style={[styles.cancelText, { color: colors.tint }]}>Cancel</Text>
              </TouchableOpacity>
              <Text style={[styles.title, themedStyles.title]}>
                {editingPerson ? "Edit Contact" : "New Contact"}
              </Text>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={handleSave}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={colors.tint} />
                ) : (
                  <Text style={[styles.saveText, { color: colors.tint }]}>Done</Text>
                )}
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Profile Photo */}
              <View style={styles.photoSection}>
                <TouchableOpacity
                  style={styles.photoContainer}
                  onPress={pickImage}
                  disabled={isUploadingImage}
                  activeOpacity={0.7}
                >
                  {profileImageUri ? (
                    <Image
                      source={{ uri: profileImageUri }}
                      style={styles.profileImage}
                    />
                  ) : (
                    <View style={[styles.photoPlaceholder, { backgroundColor: colors.avatarAccent }]}>
                      {firstName ? (
                        <Text style={[styles.photoInitials, { color: colors.avatarAccentText }]}>
                          {firstName[0]}{lastName?.[0] || ""}
                        </Text>
                      ) : (
                        <Camera size={32} color={colors.avatarAccentText} strokeWidth={1.5} />
                      )}
                    </View>
                  )}
                  {isUploadingImage && (
                    <View style={styles.uploadingOverlay}>
                      <ActivityIndicator size="small" color="#fff" />
                    </View>
                  )}
                  <View style={[styles.cameraButton, { backgroundColor: colors.tint }]}>
                    <Camera size={14} color="#fff" strokeWidth={2} />
                  </View>
                </TouchableOpacity>
                {profileImageUri && (
                  <TouchableOpacity
                    style={styles.removePhotoButton}
                    onPress={() => setProfileImageUri(null)}
                  >
                    <Text style={styles.removePhotoText}>Remove Photo</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Name Section */}
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { backgroundColor: "#3b82f620" }]}>
                    <User size={16} color="#3b82f6" strokeWidth={2} />
                  </View>
                  <View style={styles.inputFieldsContainer}>
                    <TextInput
                      style={[styles.input, themedStyles.inputText, styles.inputWithBorder, themedStyles.inputBorder]}
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="First Name"
                      placeholderTextColor={themedStyles.inputPlaceholder}
                      autoCapitalize="words"
                    />
                    <TextInput
                      style={[styles.input, themedStyles.inputText]}
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Last Name"
                      placeholderTextColor={themedStyles.inputPlaceholder}
                      autoCapitalize="words"
                    />
                  </View>
                </View>
              </View>

              {/* Contact Info Section */}
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { backgroundColor: "#22c55e20" }]}>
                    <Phone size={16} color="#22c55e" strokeWidth={2} />
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputFlex, themedStyles.inputText]}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="Phone"
                    placeholderTextColor={themedStyles.inputPlaceholder}
                    keyboardType="phone-pad"
                  />
                </View>
                <View style={[styles.separator, themedStyles.inputBorder]} />
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { backgroundColor: "#f9731620" }]}>
                    <Mail size={16} color="#f97316" strokeWidth={2} />
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputFlex, themedStyles.inputText]}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email"
                    placeholderTextColor={themedStyles.inputPlaceholder}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
              </View>

              {/* Address Section */}
              <Text style={[styles.sectionLabel, themedStyles.sectionTitle]}>ADDRESS</Text>
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { backgroundColor: "#ef444420" }]}>
                    <MapPin size={16} color="#ef4444" strokeWidth={2} />
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputFlex, themedStyles.inputText]}
                    value={addressLine1}
                    onChangeText={setAddressLine1}
                    placeholder="Street Address"
                    placeholderTextColor={themedStyles.inputPlaceholder}
                    autoCapitalize="words"
                  />
                </View>
                <View style={[styles.separator, themedStyles.inputBorder]} />
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { opacity: 0 }]}>
                    <MapPin size={16} color="#ef4444" strokeWidth={2} />
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputFlex, themedStyles.inputText]}
                    value={addressLine2}
                    onChangeText={setAddressLine2}
                    placeholder="Apt, Suite, Unit, etc. (Optional)"
                    placeholderTextColor={themedStyles.inputPlaceholder}
                    autoCapitalize="words"
                  />
                </View>
                <View style={[styles.separator, themedStyles.inputBorder]} />
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { opacity: 0 }]}>
                    <MapPin size={16} color="#ef4444" strokeWidth={2} />
                  </View>
                  <View style={styles.cityStateZipRow}>
                    <TextInput
                      style={[styles.input, styles.cityInput, themedStyles.inputText]}
                      value={city}
                      onChangeText={setCity}
                      placeholder="City"
                      placeholderTextColor={themedStyles.inputPlaceholder}
                      autoCapitalize="words"
                    />
                    <TextInput
                      style={[styles.input, styles.stateInput, themedStyles.inputText]}
                      value={state}
                      onChangeText={setState}
                      placeholder="ST"
                      placeholderTextColor={themedStyles.inputPlaceholder}
                      autoCapitalize="characters"
                      maxLength={2}
                    />
                    <TextInput
                      style={[styles.input, styles.zipInput, themedStyles.inputText]}
                      value={zip}
                      onChangeText={setZip}
                      placeholder="ZIP"
                      placeholderTextColor={themedStyles.inputPlaceholder}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                  </View>
                </View>
              </View>

              {/* Type Section */}
              <Text style={[styles.sectionLabel, themedStyles.sectionTitle]}>TYPE</Text>
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.typeRow}>
                  <TouchableOpacity
                    style={[
                      styles.typeButton,
                      personType === "prospect" && [styles.typeButtonActive, { backgroundColor: `${colors.tint}15`, borderColor: colors.tint }],
                      themedStyles.inputBorder,
                    ]}
                    onPress={() => setPersonType("prospect")}
                  >
                    <Text style={[
                      styles.typeButtonText,
                      { color: personType === "prospect" ? colors.tint : colors.textSecondary }
                    ]}>
                      Prospect
                    </Text>
                    {personType === "prospect" && (
                      <Check size={16} color={colors.tint} strokeWidth={2.5} />
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.typeButton,
                      personType === "supporter" && [styles.typeButtonActive, { backgroundColor: `${colors.tint}15`, borderColor: colors.tint }],
                      themedStyles.inputBorder,
                    ]}
                    onPress={() => setPersonType("supporter")}
                  >
                    <Text style={[
                      styles.typeButtonText,
                      { color: personType === "supporter" ? colors.tint : colors.textSecondary }
                    ]}>
                      Supporter
                    </Text>
                    {personType === "supporter" && (
                      <Check size={16} color={colors.tint} strokeWidth={2.5} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {/* Status Section */}
              <Text style={[styles.sectionLabel, themedStyles.sectionTitle]}>STATUS</Text>
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.statusGrid}>
                  {currentStatuses.map((status) => {
                    const isSelected = currentStatus === status.value;
                    return (
                      <TouchableOpacity
                        key={status.value}
                        style={[
                          styles.statusChip,
                          { backgroundColor: isSelected ? `${status.color}20` : isDark ? "#2c2c2e" : "#f2f2f7" },
                          isSelected && { borderColor: status.color, borderWidth: 1.5 },
                        ]}
                        onPress={() => {
                          if (personType === "prospect") {
                            setProspectStatus(status.value as ProspectStatus);
                          } else {
                            setSupporterStatus(status.value as SupporterStatus);
                          }
                        }}
                      >
                        <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                        <Text style={[
                          styles.statusChipText,
                          { color: isSelected ? status.color : colors.textSecondary }
                        ]}>
                          {status.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Notes Section */}
              <Text style={[styles.sectionLabel, themedStyles.sectionTitle]}>NOTES</Text>
              <View style={[styles.formSection, themedStyles.section]}>
                <View style={styles.inputRow}>
                  <View style={[styles.inputIconContainer, { backgroundColor: "#8b5cf620", alignSelf: "flex-start", marginTop: 4 }]}>
                    <FileText size={16} color="#8b5cf6" strokeWidth={2} />
                  </View>
                  <TextInput
                    style={[styles.input, styles.inputFlex, styles.notesInput, themedStyles.inputText]}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Add notes about this person..."
                    placeholderTextColor={themedStyles.inputPlaceholder}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                  />
                </View>
              </View>

              <View style={{ height: 40 }} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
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
  headerButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 60,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
  },
  cancelText: {
    fontSize: 17,
  },
  saveText: {
    fontSize: 17,
    fontWeight: "600",
    textAlign: "right",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 20,
  },
  photoSection: {
    alignItems: "center",
    marginBottom: 24,
  },
  photoContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    position: "relative",
  },
  profileImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  photoPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  photoInitials: {
    fontSize: 36,
    fontWeight: "600",
  },
  uploadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 50,
  },
  cameraButton: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#fff",
  },
  removePhotoButton: {
    marginTop: 12,
  },
  removePhotoText: {
    fontSize: 15,
    color: "#ef4444",
    fontWeight: "500",
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: "500",
    marginLeft: 16,
    marginBottom: 8,
    marginTop: 24,
  },
  formSection: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  inputIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  inputFieldsContainer: {
    flex: 1,
  },
  input: {
    fontSize: 17,
    paddingVertical: 10,
  },
  inputFlex: {
    flex: 1,
  },
  inputWithBorder: {
    borderBottomWidth: 0.5,
    marginBottom: 8,
    paddingBottom: 12,
  },
  separator: {
    height: 0.5,
    marginLeft: 60,
  },
  locationInputs: {
    flex: 1,
    flexDirection: "row",
    gap: 12,
  },
  cityStateZipRow: {
    flex: 1,
    flexDirection: "row",
    gap: 10,
  },
  cityInput: {
    flex: 3,
  },
  stateInput: {
    flex: 1,
    textAlign: "center",
  },
  zipInput: {
    flex: 2,
    textAlign: "center",
  },
  typeRow: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  typeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  typeButtonActive: {
    borderWidth: 1.5,
  },
  typeButtonText: {
    fontSize: 15,
    fontWeight: "500",
  },
  statusGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    padding: 14,
  },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusChipText: {
    fontSize: 14,
    fontWeight: "500",
  },
  notesInput: {
    minHeight: 80,
  },
});

export default PersonForm;
