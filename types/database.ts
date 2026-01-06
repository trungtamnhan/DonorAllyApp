// Core database types for DonorAllyApp
// Based on Supabase schema from web app

export type ProspectStatus =
  | "new"
  | "contacted"
  | "follow_up_needed"
  | "meeting_scheduled"
  | "talked"
  | "asked"
  | "decided_yes"
  | "decided_no"
  | "dont_contact";

export type SupporterStatus =
  | "active"
  | "late"
  | "at_risk"
  | "cancelled"
  | "one_time_only"
  | "inactive";

export type PersonType = "prospect" | "supporter";

export type LikelihoodRank = "A" | "B" | "C";

export type InteractionType =
  | "call"
  | "text"
  | "email"
  | "meeting"
  | "letter"
  | "dm"
  | "other";

export type InteractionDirection = "inbound" | "outbound";

export type InteractionOutcome =
  | "no_answer"
  | "left_voicemail"
  | "replied"
  | "scheduled"
  | "declined"
  | "positive"
  | "neutral"
  | "negative"
  | "other";

export type TaskType =
  | "follow_up"
  | "call"
  | "meeting"
  | "send_letter"
  | "thank_you"
  | "personal_touch"
  | "other";

// Main data types
export interface Person {
  id: string;
  organization_id: string;
  owner_user_id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  person_type: PersonType;
  prospect_status: ProspectStatus | null;
  supporter_status: SupporterStatus | null;
  likelihood_rank: LikelihoodRank | null;
  relationship_type: string | null;
  notes: string | null;
  // Address
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  // Personal
  birthday: string | null;
  anniversary: string | null;
  children_names: string | null;
  church: string | null;
  prayer_requests: string | null;
  interests: string | null;
  // Tracking
  last_contact_at: string | null;
  last_meaningful_reply_at: string | null;
  last_personal_touch_at: string | null;
  next_follow_up_at: string | null;
  follow_up_count: number;
  // SMS
  sms_opt_out: boolean;
  // Profile image
  profile_image_url: string | null;
  // Meta
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  organization_id: string;
  person_id: string | null;
  assigned_to: string;
  created_by: string;
  title: string;
  description: string | null;
  task_type: TaskType;
  due_at: string | null;
  completed_at: string | null;
  meeting_at: string | null;
  meeting_location: string | null;
  ai_generated: boolean;
  created_at: string;
  updated_at: string;
  // Joined fields
  person?: Pick<Person, "id" | "first_name" | "last_name">;
}

export interface Interaction {
  id: string;
  organization_id: string;
  person_id: string;
  user_id: string;
  interaction_type: InteractionType;
  direction: InteractionDirection;
  subject: string | null;
  content: string | null;
  outcome: InteractionOutcome | null;
  meaningful_reply: boolean;
  ai_generated: boolean;
  occurred_at: string;
  created_at: string;
}

export interface Profile {
  id: string;
  organization_id: string;
  email: string | null;
  full_name: string | null;
  phone_number: string | null;
  // Notification preferences
  push_notifications_enabled: boolean;
  push_reminder_1_hour: boolean;
  push_reminder_1_day: boolean;
  push_reminder_3_days: boolean;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: string;
  name: string;
  monthly_goal: number | null;
  timezone: string | null;
  created_at: string;
  updated_at: string;
}

// SMS Types
export type SMSDirection = "inbound" | "outbound";

export interface SMSMessage {
  id: string;
  organization_id: string;
  person_id: string | null;
  user_id: string | null;
  direction: SMSDirection;
  phone_number: string;
  content: string;
  media_urls: string[] | null;
  twilio_sid: string | null;
  twilio_status: string | null;
  twilio_error_code: string | null;
  twilio_error_message: string | null;
  conversation_status: string | null;
  read_at: string | null;
  created_at: string;
  sent_at: string | null;
  delivered_at: string | null;
}

export interface SMSConversation {
  person_id: string;
  person: Pick<Person, "id" | "first_name" | "last_name" | "phone">;
  last_message: SMSMessage;
  unread_count: number;
}

// Goal types
export type GoalStatus = "draft" | "active" | "completed" | "cancelled";

export interface Goal {
  id: string;
  organization_id: string;
  created_by: string | null;
  name: string;
  start_date: string;
  end_date: string;
  starting_support_cents: number;
  target_support_cents: number;
  avg_gift_cents: number;
  commit_rate: number;
  schedule_rate: number;
  answer_rate: number;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
}

// Transaction types
export type TransactionStatus = "paid" | "pending" | "refunded" | "failed";
export type TransactionFrequency = "one_time" | "monthly" | "quarterly" | "annual";

export interface Transaction {
  id: string;
  organization_id: string;
  person_id: string | null;
  fund_id: string | null;
  commitment_id: string | null;
  gross_amount_cents: number;
  fee_cents: number | null;
  net_amount_cents: number;
  transaction_date: string;
  transaction_timestamp: string | null;
  status: TransactionStatus | null;
  frequency: TransactionFrequency | null;
  payment_method: string | null;
  external_id: string | null;
  external_donor_id: string | null;
  import_batch_id: string | null;
  notes: string | null;
  created_at: string;
}

// Helper types
export type PersonWithInteractions = Person & {
  interactions: Interaction[];
};

export type TaskWithPerson = Task & {
  person: Pick<Person, "id" | "first_name" | "last_name"> | null;
};

export type SMSMessageWithPerson = SMSMessage & {
  person: Pick<Person, "id" | "first_name" | "last_name"> | null;
};
