import { useState, useCallback, forwardRef, useImperativeHandle, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import BottomSheet, { BottomSheetView, BottomSheetBackdrop, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { supabase } from "@/lib/supabase/client";
import { InteractionType } from "@/types/database";

const INTERACTION_TYPES: { type: InteractionType; label: string; icon: string }[] = [
  { type: "phone_call", label: "Call", icon: "phone" },
  { type: "text_message", label: "Text", icon: "comment" },
  { type: "email", label: "Email", icon: "envelope" },
  { type: "meeting", label: "Meeting", icon: "users" },
  { type: "note", label: "Note", icon: "sticky-note" },
  { type: "other", label: "Other", icon: "ellipsis-h" },
];

interface InteractionFormProps {
  personId: string;
  personName: string;
  onSuccess?: () => void;
}

export interface InteractionFormRef {
  open: () => void;
  close: () => void;
}

const InteractionForm = forwardRef<InteractionFormRef, InteractionFormProps>(
  ({ personId, personName, onSuccess }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const [selectedType, setSelectedType] = useState<InteractionType>("phone_call");
    const [content, setContent] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    useImperativeHandle(ref, () => ({
      open: () => bottomSheetRef.current?.expand(),
      close: () => bottomSheetRef.current?.close(),
    }));

    const renderBackdrop = useCallback(
      (props: any) => (
        <BottomSheetBackdrop
          {...props}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
          opacity={0.5}
        />
      ),
      []
    );

    const handleSubmit = async () => {
      if (isSubmitting) return;

      setIsSubmitting(true);
      try {
        const { error } = await supabase.from("interactions").insert({
          person_id: personId,
          interaction_type: selectedType,
          content: content.trim() || null,
          occurred_at: new Date().toISOString(),
        });

        if (error) {
          console.error("Error logging interaction:", error);
          return;
        }

        // Update last_contact_at on the person
        await supabase
          .from("people")
          .update({ last_contact_at: new Date().toISOString() })
          .eq("id", personId);

        // Reset form and close
        setContent("");
        setSelectedType("phone_call");
        bottomSheetRef.current?.close();
        onSuccess?.();
      } catch (error) {
        console.error("Error:", error);
      } finally {
        setIsSubmitting(false);
      }
    };

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={["70%"]}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={styles.bottomSheetBackground}
        handleIndicatorStyle={styles.handleIndicator}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
      >
        <BottomSheetView style={styles.contentContainer}>
          <Text style={styles.title}>Log Interaction</Text>
            <Text style={styles.subtitle}>with {personName}</Text>

            {/* Interaction Type Selector */}
            <View style={styles.typeGrid}>
              {INTERACTION_TYPES.map((item) => (
                <TouchableOpacity
                  key={item.type}
                  style={[
                    styles.typeButton,
                    selectedType === item.type && styles.typeButtonSelected,
                  ]}
                  onPress={() => setSelectedType(item.type)}
                >
                  <FontAwesome
                    name={item.icon as any}
                    size={20}
                    color={selectedType === item.type ? "#fff" : "#64748b"}
                  />
                  <Text
                    style={[
                      styles.typeLabel,
                      selectedType === item.type && styles.typeLabelSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Notes Input */}
            <BottomSheetTextInput
              style={styles.notesInput}
              placeholder="Add notes (optional)..."
              placeholderTextColor="#94a3b8"
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <FontAwesome name="check" size={18} color="#fff" />
                  <Text style={styles.submitText}>Log Interaction</Text>
                </>
              )}
            </TouchableOpacity>
        </BottomSheetView>
      </BottomSheet>
    );
  }
);

InteractionForm.displayName = "InteractionForm";

export default InteractionForm;

const styles = StyleSheet.create({
  bottomSheetBackground: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handleIndicator: {
    backgroundColor: "#d1d5db",
    width: 40,
  },
  contentContainer: {
    flex: 1,
    padding: 24,
    paddingTop: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#1e293b",
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: "#64748b",
    textAlign: "center",
    marginTop: 4,
    marginBottom: 20,
  },
  typeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
  },
  typeButton: {
    width: "31%",
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    gap: 6,
  },
  typeButtonSelected: {
    backgroundColor: "#3b82f6",
  },
  typeLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
  },
  typeLabelSelected: {
    color: "#fff",
  },
  notesInput: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: "#1e293b",
    minHeight: 100,
    marginBottom: 20,
  },
  submitButton: {
    backgroundColor: "#22c55e",
    paddingVertical: 16,
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
});
