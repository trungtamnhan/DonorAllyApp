import { create } from "zustand";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { Profile, Organization } from "@/types/database";
import { initializePushNotifications } from "@/lib/notifications/push-token";
import { addNotificationResponseReceivedListener, handleInitialNotification } from "@/lib/notifications/handlers";

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  organization: Organization | null;
  isLoading: boolean;
  isInitialized: boolean;

  // Actions
  initialize: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  setSession: (session: Session | null) => void;
  fetchProfile: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  organization: null,
  isLoading: true,
  isInitialized: false,

  initialize: async () => {
    try {
      // Get current session
      const {
        data: { session },
      } = await supabase.auth.getSession();

      set({ session, user: session?.user ?? null });

      if (session?.user) {
        await get().fetchProfile();
        // Initialize push notifications for existing session
        await initializePushNotifications();
        // Set up notification tap listener
        addNotificationResponseReceivedListener();
        // Handle if app was opened via notification
        await handleInitialNotification();
      }

      // Listen for auth changes
      supabase.auth.onAuthStateChange(async (event, session) => {
        set({ session, user: session?.user ?? null });

        if (event === "SIGNED_IN" && session?.user) {
          await get().fetchProfile();
          // Initialize push notifications on sign in
          await initializePushNotifications();
          // Set up notification tap listener
          addNotificationResponseReceivedListener();
          // Handle if app was opened via notification
          await handleInitialNotification();
        } else if (event === "SIGNED_OUT") {
          set({ profile: null, organization: null });
        }
      });
    } catch (error) {
      console.error("Error initializing auth:", error);
    } finally {
      set({ isLoading: false, isInitialized: true });
    }
  },

  signIn: async (email: string, password: string) => {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error };
      }

      set({ session: data.session, user: data.user });

      if (data.user) {
        await get().fetchProfile();
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    } finally {
      set({ isLoading: false });
    }
  },

  signOut: async () => {
    set({ isLoading: true });
    try {
      await supabase.auth.signOut();
      set({ session: null, user: null, profile: null, organization: null });
    } catch (error) {
      console.error("Error signing out:", error);
    } finally {
      set({ isLoading: false });
    }
  },

  setSession: (session) => {
    set({ session, user: session?.user ?? null });
  },

  fetchProfile: async () => {
    const { user } = get();
    if (!user) return;

    try {
      // Fetch profile with organization
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (profileError) {
        console.error("Error fetching profile:", profileError);
        return;
      }

      set({ profile });

      // Fetch organization if profile has org_id
      if (profile?.organization_id) {
        const { data: organization, error: orgError } = await supabase
          .from("organizations")
          .select("*")
          .eq("id", profile.organization_id)
          .single();

        if (orgError) {
          console.error("Error fetching organization:", orgError);
          return;
        }

        set({ organization });
      }
    } catch (error) {
      console.error("Error fetching profile data:", error);
    }
  },
}));
