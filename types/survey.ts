// Survey Types for DonorAllyApp
// Based on web app survey implementation

export type GivingMotivation =
  | "vision"
  | "impact"
  | "relationship"
  | "obedience"
  | "results"
  | "other";

export type PreferredContactMethod = "email" | "text" | "phone" | "mail";

export type ContactFrequency = "weekly" | "biweekly" | "monthly" | "quarterly";

export type SurveySentVia = "sms" | "email" | "manual";

// Survey Token
export interface SurveyToken {
  id: string;
  organization_id: string;
  person_id: string;
  token: string;
  expires_at: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  last_sent_at: string | null;
  last_sent_via: SurveySentVia | null;
}

// Survey Response (stored in database)
export interface SurveyResponse {
  id: string;
  organization_id: string;
  person_id: string;
  token_id: string | null;
  response_data: SurveyFormData;

  // Parsed fields
  giving_motivation: GivingMotivation[] | null;
  giving_motivation_other: string | null;
  preferred_contact_method: PreferredContactMethod | null;
  contact_frequency: ContactFrequency | null;
  newsletter_opt_in: boolean | null;
  best_time_to_reach: string | null;

  // Open-ended
  what_drew_you: string | null;
  want_to_know_more: string | null;
  prayer_requests_response: string | null;

  // Metadata
  submitted_at: string;
  ip_address: string | null;
  user_agent: string | null;

  // AI processing
  ai_parsed_at: string | null;
  ai_insights: Record<string, unknown> | null;
}

// Form data structure (what user submits)
export interface SurveyFormData {
  // Section 1: Giving Motivation
  givingMotivation: GivingMotivation[];
  givingMotivationOther?: string;

  // Section 2: Personal & Family
  birthday?: string; // YYYY-MM-DD format
  birthdayPreferNotToSay?: boolean;
  isMarried?: boolean;
  spouseName?: string;
  anniversary?: string; // YYYY-MM-DD format
  childrenNames?: string;
  church?: string;
  interests?: string[];

  // Section 3: Communication Preferences
  preferredContactMethod?: PreferredContactMethod;
  contactFrequency?: ContactFrequency;
  newsletterOptIn?: boolean;
  bestTimeToReach?: string;

  // Section 4: Open-Ended
  whatDrewYou?: string;
  wantToKnowMore?: string;
  prayerRequests?: string;
}

// Survey status for a person
export interface SurveyStatus {
  lastSurveyAt: string | null;
  lastSentAt: string | null;
  hasActiveToken: boolean;
}

// Survey link result
export interface SurveyLinkResult {
  success: boolean;
  url?: string;
  tokenId?: string;
  error?: string;
}
