import { supabase, getSession } from "@/lib/supabase/client";
import type { SurveyStatus, SurveyLinkResult } from "@/types/survey";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

/**
 * Get or create a survey link for a person
 */
export async function getSurveyLink(personId: string): Promise<SurveyLinkResult> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const response = await fetch(`${API_URL}/api/survey/link`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ personId }),
    });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.error || "Failed to get survey link" };
    }

    const data = await response.json();
    return {
      success: true,
      url: data.url,
      tokenId: data.tokenId,
    };
  } catch (error) {
    console.error("Error getting survey link:", error);
    return { success: false, error: "Network error" };
  }
}

/**
 * Send a survey link to a person via SMS
 */
export async function sendSurveyViaSms(
  personId: string,
  tokenId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const response = await fetch(`${API_URL}/api/survey/send-sms`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ personId, tokenId }),
    });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.error || "Failed to send survey" };
    }

    return { success: true };
  } catch (error) {
    console.error("Error sending survey:", error);
    return { success: false, error: "Network error" };
  }
}

/**
 * Get survey status for a person (last completed, last sent, has active token)
 */
export async function getSurveyStatus(personId: string): Promise<SurveyStatus | null> {
  try {
    // Get person's last survey completion
    const { data: person } = await supabase
      .from("people")
      .select("last_survey_completed_at")
      .eq("id", personId)
      .single();

    // Get active token if exists
    const { data: token } = await supabase
      .from("survey_tokens")
      .select("last_sent_at")
      .eq("person_id", personId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    return {
      lastSurveyAt: person?.last_survey_completed_at || null,
      lastSentAt: token?.last_sent_at || null,
      hasActiveToken: !!token,
    };
  } catch (error) {
    console.error("Error getting survey status:", error);
    return null;
  }
}

/**
 * Send survey to multiple people (bulk send)
 */
export async function sendBulkSurvey(options: {
  personIds?: string[];
  segmentId?: string;
  filter?: {
    personType?: "prospect" | "supporter";
    status?: string;
  };
}): Promise<{ success: boolean; sentCount?: number; failedCount?: number; error?: string }> {
  const session = await getSession();
  if (!session) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const response = await fetch(`${API_URL}/api/survey/send-bulk`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(options),
    });

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: error.error || "Failed to send surveys" };
    }

    const data = await response.json();
    return {
      success: true,
      sentCount: data.sentCount,
      failedCount: data.failedCount,
    };
  } catch (error) {
    console.error("Error sending bulk surveys:", error);
    return { success: false, error: "Network error" };
  }
}

/**
 * Get count of people who would receive survey based on filter
 */
export async function getSurveyRecipientCount(filter: {
  personType?: "prospect" | "supporter";
  status?: string;
  excludeRecentlySent?: boolean;
}): Promise<number> {
  try {
    let query = supabase
      .from("people")
      .select("id", { count: "exact", head: true })
      .is("archived_at", null)
      .not("phone", "is", null)
      .eq("sms_opt_out", false);

    if (filter.personType) {
      query = query.eq("person_type", filter.personType);
    }

    if (filter.status && filter.status !== "all") {
      query = query.or(
        `prospect_status.eq.${filter.status},supporter_status.eq.${filter.status}`
      );
    }

    const { count, error } = await query;
    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error("Error getting recipient count:", error);
    return 0;
  }
}
