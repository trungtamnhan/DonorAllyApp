import { useState, useEffect, useCallback, useMemo, useRef, useLayoutEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  ActionSheetIOS,
  Platform,
  Modal,
  Pressable,
} from "react-native";
import { useRouter, useNavigation } from "expo-router";
import {
  RefreshCw,
  DollarSign,
  Users,
  ChevronRight,
  Clock,
  Handshake,
  AlertTriangle,
  Target,
  Calendar,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  UserPlus,
  Sparkles,
  Plus,
  Phone,
  MessageSquare,
  Heart,
  Ban,
  UserMinus,
  Gift,
  Settings,
  X,
} from "lucide-react-native";
import { useAuthStore } from "@/stores/auth-store";
import { supabase } from "@/lib/supabase/client";
import { useTheme } from "@/hooks/useTheme";
import { Goal } from "@/types/database";
import GoalDetailSheet, { GoalDetailSheetRef } from "@/components/goals/GoalDetailSheet";
import { GoalDonut } from "@/components/ui/CircularProgress";

type TabType = "support" | "goals";

interface SupportStats {
  recurringThisMonth: number;
  oneTimeThisMonth: number;
  activeSupporters: number;
  pendingGifts: number;
  failedGifts: number;
  needsPersonalTouch: number;
}

interface MonthlyComparison {
  thisMonth: number;
  lastMonth: number;
  avgMonthly: number;
}

interface RecentTransaction {
  id: string;
  personName: string;
  personId: string;
  amount: number;
  frequency: string;
  date: string;
}

interface SupporterChange {
  id: string;
  personId: string;
  personName: string;
  type: "new" | "increased" | "decreased" | "stopped";
  previousAmount?: number;
  currentAmount?: number;
  changeAmount?: number;
  date: string;
}

interface ActivityItem {
  id: string;
  type: "new_supporter" | "increased" | "decreased" | "stopped" | "gift" | "failed" | "canceled" | "lapsed";
  personId: string;
  personName: string;
  amount?: number;
  previousAmount?: number;
  currentAmount?: number;
  frequency?: string;
  date: string;
  timestamp: number;
}

interface ThankYouItem {
  id: string;
  personId: string;
  personName: string;
  amount: number;
  frequency: string;
  date: string;
}

interface GoalWithMetrics {
  goal: Goal;
  currentSupport: number;
  totalMeetings: number;
  totalCalls: number;
  meetingsThisWeek: number;
  callsThisWeek: number;
}

interface GoalData {
  goal: Goal | null;
  currentSupport: number;
  totalMeetings: number;
  totalCalls: number;
  meetingsThisWeek: number;
  callsThisWeek: number;
}


export default function SupportScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { profile, organization } = useAuthStore();
  const { colors, isDark } = useTheme();
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("support");
  const [stats, setStats] = useState<SupportStats>({
    recurringThisMonth: 0,
    oneTimeThisMonth: 0,
    activeSupporters: 0,
    pendingGifts: 0,
    failedGifts: 0,
    needsPersonalTouch: 0,
  });
  const [allGoals, setAllGoals] = useState<GoalWithMetrics[]>([]);
  const [selectedGoal, setSelectedGoal] = useState<GoalWithMetrics | null>(null);
  const [monthlyComparison, setMonthlyComparison] = useState<MonthlyComparison>({
    thisMonth: 0,
    lastMonth: 0,
    avgMonthly: 0,
  });
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [supporterChanges, setSupporterChanges] = useState<SupporterChange[]>([]);
  const [activityFeed, setActivityFeed] = useState<ActivityItem[]>([]);
  const [goalData, setGoalData] = useState<GoalData>({
    goal: null,
    currentSupport: 0,
    totalMeetings: 0,
    totalCalls: 0,
    meetingsThisWeek: 0,
    callsThisWeek: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [thankYouQueue, setThankYouQueue] = useState<ThankYouItem[]>([]);
  const goalSheetRef = useRef<GoalDetailSheetRef>(null);

  // Dynamic styles based on theme
  const themedStyles = useMemo(() => ({
    container: { backgroundColor: isDark ? "#000" : "#f8fafc" },
    card: {
      backgroundColor: isDark ? "#1c1c1e" : "#fff",
      borderColor: isDark ? "#38383a" : "#e2e8f0",
    },
    cardText: { color: colors.text },
    cardSubtext: { color: colors.textSecondary },
    sectionTitle: { color: colors.text },
  }), [colors, isDark]);

  // Show action sheet for quick actions
  const showActionSheet = useCallback(() => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", "Add Person", "Log Call", "Log Meeting"],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) {
            router.push({ pathname: "/(tabs)/people", params: { action: "add" } });
          } else if (buttonIndex === 2) {
            router.push({ pathname: "/(tabs)/assistant", params: { prompt: "Log a call" } });
          } else if (buttonIndex === 3) {
            router.push({ pathname: "/(tabs)/assistant", params: { prompt: "Log a meeting" } });
          }
        }
      );
    } else {
      setActionSheetVisible(true);
    }
  }, [router]);

  // Configure header with settings and add buttons
  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => router.push("/(tabs)/settings")}
        >
          <Settings size={22} color={colors.tint} strokeWidth={2} />
        </TouchableOpacity>
      ),
      headerRight: () => (
        <TouchableOpacity
          style={styles.headerButton}
          onPress={showActionSheet}
        >
          <Plus size={26} color={colors.tint} strokeWidth={2} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, colors, router, showActionSheet]);

  const fetchData = useCallback(async () => {
    try {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59).toISOString();
      const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

      // Fetch all data in parallel
      const [
        recurringRes,
        oneTimeRes,
        activeSupportersRes,
        pendingRes,
        failedRes,
        needsTouchRes,
        goalsRes,
        activeSupportersWithTransactionsRes,
        // New queries for monthly comparison
        lastMonthTransactionsRes,
        sixMonthTransactionsRes,
        // Recent transactions
        recentTransactionsRes,
        // New supporters this month
        newSupportersRes,
        // All supporters with transactions for pattern detection
        supportersWithHistoryRes,
        // Failed transactions for activity feed
        failedTransactionsRes,
        // Canceled transactions for activity feed
        canceledTransactionsRes,
        // Lapsed supporters
        lapsedSupportersRes,
        // Thank you queue (recent paid gifts)
        thankYouQueueRes,
      ] = await Promise.all([
        // Recurring this month
        supabase
          .from("transactions")
          .select("net_amount_cents")
          .eq("frequency", "monthly")
          .eq("status", "paid")
          .gte("transaction_date", startOfMonth),
        // One-time this month
        supabase
          .from("transactions")
          .select("net_amount_cents")
          .eq("frequency", "one_time")
          .eq("status", "paid")
          .gte("transaction_date", startOfMonth),
        // Active supporters count
        supabase
          .from("people")
          .select("id", { count: "exact", head: true })
          .eq("person_type", "supporter")
          .eq("supporter_status", "active")
          .is("archived_at", null),
        // Pending gifts count
        supabase
          .from("transactions")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        // Failed gifts count
        supabase
          .from("transactions")
          .select("id", { count: "exact", head: true })
          .eq("status", "failed"),
        // Needs personal touch (supporters not touched in 30+ days)
        supabase
          .from("people")
          .select("id", { count: "exact", head: true })
          .eq("person_type", "supporter")
          .is("archived_at", null)
          .or(`last_personal_touch_at.is.null,last_personal_touch_at.lt.${thirtyDaysAgo}`),
        // All goals - fetch all fields
        supabase
          .from("goals")
          .select("*")
          .order("created_at", { ascending: false }),
        // Active supporters with their monthly transactions (to calculate current monthly support level)
        supabase
          .from("people")
          .select(`
            id,
            supporter_status,
            transactions (
              net_amount_cents,
              transaction_date,
              frequency,
              status
            )
          `)
          .eq("person_type", "supporter")
          .eq("supporter_status", "active")
          .is("archived_at", null),
        // Last month's transactions
        supabase
          .from("transactions")
          .select("net_amount_cents")
          .eq("status", "paid")
          .gte("transaction_date", startOfLastMonth)
          .lte("transaction_date", endOfLastMonth),
        // Last 6 months transactions for average
        supabase
          .from("transactions")
          .select("net_amount_cents, transaction_date")
          .eq("status", "paid")
          .gte("transaction_date", sixMonthsAgo),
        // Recent transactions with person info
        supabase
          .from("transactions")
          .select(`
            id,
            net_amount_cents,
            frequency,
            transaction_date,
            person:people!transactions_person_id_fkey (
              id,
              first_name,
              last_name
            )
          `)
          .eq("status", "paid")
          .order("transaction_date", { ascending: false })
          .limit(10),
        // New supporters this month (became active this month)
        supabase
          .from("people")
          .select("id, first_name, last_name, supporter_status_changed_at")
          .eq("person_type", "supporter")
          .eq("supporter_status", "active")
          .is("archived_at", null)
          .gte("supporter_status_changed_at", startOfMonth),
        // Supporters with their transaction history for pattern detection
        supabase
          .from("people")
          .select(`
            id,
            first_name,
            last_name,
            person_type,
            supporter_status,
            transactions (
              id,
              net_amount_cents,
              transaction_date,
              frequency,
              status
            )
          `)
          .eq("person_type", "supporter")
          .is("archived_at", null),
        // Failed transactions (last 30 days)
        supabase
          .from("transactions")
          .select(`
            id,
            net_amount_cents,
            frequency,
            transaction_date,
            person:people!transactions_person_id_fkey (
              id,
              first_name,
              last_name
            )
          `)
          .eq("status", "failed")
          .gte("transaction_date", thirtyDaysAgo)
          .order("transaction_date", { ascending: false })
          .limit(10),
        // Canceled transactions (last 30 days)
        supabase
          .from("transactions")
          .select(`
            id,
            net_amount_cents,
            frequency,
            transaction_date,
            person:people!transactions_person_id_fkey (
              id,
              first_name,
              last_name
            )
          `)
          .eq("status", "canceled")
          .gte("transaction_date", thirtyDaysAgo)
          .order("transaction_date", { ascending: false })
          .limit(10),
        // Lapsed supporters
        supabase
          .from("people")
          .select("id, first_name, last_name, supporter_status_changed_at")
          .eq("person_type", "supporter")
          .eq("supporter_status", "lapsed")
          .is("archived_at", null)
          .order("supporter_status_changed_at", { ascending: false })
          .limit(10),
        // Thank you queue - recent paid gifts (last 7 days)
        supabase
          .from("transactions")
          .select(`
            id,
            net_amount_cents,
            frequency,
            transaction_date,
            person:people!transactions_person_id_fkey (
              id,
              first_name,
              last_name
            )
          `)
          .eq("status", "paid")
          .gte("transaction_date", sevenDaysAgo)
          .order("transaction_date", { ascending: false })
          .limit(10),
      ]);

      // Calculate recurring total
      const recurringTotal = (recurringRes.data || []).reduce(
        (sum, t) => sum + (t.net_amount_cents || 0),
        0
      );

      // Calculate one-time total
      const oneTimeTotal = (oneTimeRes.data || []).reduce(
        (sum, t) => sum + (t.net_amount_cents || 0),
        0
      );

      setStats({
        recurringThisMonth: recurringTotal,
        oneTimeThisMonth: oneTimeTotal,
        activeSupporters: activeSupportersRes.count || 0,
        pendingGifts: pendingRes.count || 0,
        failedGifts: failedRes.count || 0,
        needsPersonalTouch: needsTouchRes.count || 0,
      });

      // Calculate monthly comparison (This Month, Last Month, Avg Monthly)
      const thisMonthTotal = recurringTotal + oneTimeTotal;
      const lastMonthTotal = (lastMonthTransactionsRes.data || []).reduce(
        (sum, t) => sum + (t.net_amount_cents || 0),
        0
      );

      // Calculate average monthly over the last 6 months
      const sixMonthData = sixMonthTransactionsRes.data || [];
      const monthlyTotals: { [key: string]: number } = {};
      for (const t of sixMonthData) {
        const monthKey = t.transaction_date.substring(0, 7); // "YYYY-MM"
        monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + (t.net_amount_cents || 0);
      }
      const monthCount = Object.keys(monthlyTotals).length || 1;
      const avgMonthlyTotal = Object.values(monthlyTotals).reduce((sum, val) => sum + val, 0) / monthCount;

      setMonthlyComparison({
        thisMonth: thisMonthTotal,
        lastMonth: lastMonthTotal,
        avgMonthly: avgMonthlyTotal,
      });

      // Process recent transactions
      const recentTxns: RecentTransaction[] = (recentTransactionsRes.data || []).map((t: any) => ({
        id: t.id,
        personName: t.person ? `${t.person.first_name || ""} ${t.person.last_name || ""}`.trim() : "Unknown",
        personId: t.person?.id || "",
        amount: t.net_amount_cents || 0,
        frequency: t.frequency || "one_time",
        date: t.transaction_date,
      }));
      setRecentTransactions(recentTxns);

      // Process supporter changes (new supporters)
      const changes: SupporterChange[] = (newSupportersRes.data || []).map((p: any) => ({
        id: `new-${p.id}`,
        personId: p.id,
        personName: `${p.first_name || ""} ${p.last_name || ""}`.trim(),
        type: "new" as const,
        date: p.supporter_status_changed_at || new Date().toISOString(),
      }));
      setSupporterChanges(changes);

      // Build unified activity feed with giving pattern changes
      const activities: ActivityItem[] = [];

      // Add new supporters to activity feed
      for (const p of newSupportersRes.data || []) {
        activities.push({
          id: `new-${p.id}`,
          type: "new_supporter",
          personId: p.id,
          personName: `${p.first_name || ""} ${p.last_name || ""}`.trim(),
          date: p.supporter_status_changed_at || now.toISOString(),
          timestamp: new Date(p.supporter_status_changed_at || now).getTime(),
        });
      }

      // Detect giving pattern changes
      const supportersHistory = supportersWithHistoryRes.data || [];
      const twoMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1);

      for (const supporter of supportersHistory) {
        const personName = `${supporter.first_name || ""} ${supporter.last_name || ""}`.trim();
        const transactions = (supporter.transactions || []) as Array<{
          id: string;
          net_amount_cents: number;
          transaction_date: string;
          frequency: string;
          status: string;
        }>;

        // Only look at paid monthly transactions
        const monthlyTxns = transactions
          .filter(t => t.frequency === "monthly" && t.status === "paid")
          .sort((a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime());

        if (monthlyTxns.length < 2) continue;

        // Group by month to get monthly amounts
        const monthlyAmounts: { [key: string]: number } = {};
        for (const t of monthlyTxns) {
          const monthKey = t.transaction_date.substring(0, 7);
          if (!monthlyAmounts[monthKey]) {
            monthlyAmounts[monthKey] = t.net_amount_cents;
          }
        }

        const months = Object.keys(monthlyAmounts).sort().reverse();
        if (months.length < 2) continue;

        const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const lastMonthKey = `${now.getFullYear()}-${String(now.getMonth()).padStart(2, "0")}`;
        const twoMonthsKey = `${now.getFullYear()}-${String(now.getMonth() - 1).padStart(2, "0")}`;

        // Check for recent changes (compare last 2 available months)
        const recentMonth = monthlyAmounts[currentMonthKey] ?? monthlyAmounts[lastMonthKey];
        const previousMonth = monthlyAmounts[lastMonthKey] ?? monthlyAmounts[twoMonthsKey];

        if (recentMonth !== undefined && previousMonth !== undefined && recentMonth !== previousMonth) {
          const changeType: ActivityItem["type"] = recentMonth > previousMonth ? "increased" : "decreased";

          // Skip if this person was already added as a new supporter
          if (activities.some(a => a.personId === supporter.id && a.type === "new_supporter")) {
            continue;
          }

          activities.push({
            id: `change-${supporter.id}`,
            type: changeType,
            personId: supporter.id,
            personName,
            previousAmount: previousMonth,
            currentAmount: recentMonth,
            date: now.toISOString(),
            timestamp: now.getTime() - Math.random() * 1000, // Slight offset for ordering
          });
        }

        // Check for stopped giving (had transactions but none in last 60 days)
        const lastTxnDate = new Date(monthlyTxns[0].transaction_date);
        const daysSinceLastTxn = Math.floor((now.getTime() - lastTxnDate.getTime()) / (1000 * 60 * 60 * 24));

        if (daysSinceLastTxn > 60 && supporter.supporter_status === "active") {
          // Skip if already in activities
          if (activities.some(a => a.personId === supporter.id)) {
            continue;
          }

          activities.push({
            id: `stopped-${supporter.id}`,
            type: "stopped",
            personId: supporter.id,
            personName,
            previousAmount: monthlyTxns[0].net_amount_cents,
            date: lastTxnDate.toISOString(),
            timestamp: lastTxnDate.getTime(),
          });
        }
      }

      // Add failed transactions to activity feed
      for (const t of failedTransactionsRes.data || []) {
        const person = t.person as { id: string; first_name: string; last_name: string } | null;
        if (!person) continue;
        activities.push({
          id: `failed-${t.id}`,
          type: "failed",
          personId: person.id,
          personName: `${person.first_name || ""} ${person.last_name || ""}`.trim(),
          amount: t.net_amount_cents,
          frequency: t.frequency,
          date: t.transaction_date,
          timestamp: new Date(t.transaction_date).getTime(),
        });
      }

      // Add canceled transactions to activity feed
      for (const t of canceledTransactionsRes.data || []) {
        const person = t.person as { id: string; first_name: string; last_name: string } | null;
        if (!person) continue;
        activities.push({
          id: `canceled-${t.id}`,
          type: "canceled",
          personId: person.id,
          personName: `${person.first_name || ""} ${person.last_name || ""}`.trim(),
          amount: t.net_amount_cents,
          frequency: t.frequency,
          date: t.transaction_date,
          timestamp: new Date(t.transaction_date).getTime(),
        });
      }

      // Add lapsed supporters to activity feed
      for (const p of lapsedSupportersRes.data || []) {
        // Skip if already in activities
        if (activities.some(a => a.personId === p.id)) continue;
        activities.push({
          id: `lapsed-${p.id}`,
          type: "lapsed",
          personId: p.id,
          personName: `${p.first_name || ""} ${p.last_name || ""}`.trim(),
          date: p.supporter_status_changed_at || now.toISOString(),
          timestamp: new Date(p.supporter_status_changed_at || now).getTime(),
        });
      }

      // Sort activities by timestamp (most recent first)
      activities.sort((a, b) => b.timestamp - a.timestamp);
      setActivityFeed(activities.slice(0, 15)); // Keep top 15

      // Process thank you queue
      const thankYouItems: ThankYouItem[] = (thankYouQueueRes.data || []).map((t: any) => ({
        id: t.id,
        personId: t.person?.id || "",
        personName: t.person ? `${t.person.first_name || ""} ${t.person.last_name || ""}`.trim() : "Unknown",
        amount: t.net_amount_cents || 0,
        frequency: t.frequency || "one_time",
        date: t.transaction_date,
      })).filter((item: ThankYouItem) => item.personId);
      setThankYouQueue(thankYouItems);

      // Calculate current monthly support level from active supporters
      // For each active supporter, find their most recent monthly transaction amount
      let currentMonthly = 0;
      const supporters = activeSupportersWithTransactionsRes.data || [];

      for (const supporter of supporters) {
        const transactions = (supporter.transactions || []) as Array<{
          net_amount_cents: number;
          transaction_date: string;
          frequency: string;
          status: string;
        }>;

        // Find the most recent paid monthly transaction
        const monthlyTransactions = transactions
          .filter(t => t.frequency === "monthly" && t.status === "paid")
          .sort((a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime());

        if (monthlyTransactions.length > 0) {
          currentMonthly += monthlyTransactions[0].net_amount_cents || 0;
        }
      }

      // Process all goals and fetch interaction data for each
      const goalsWithMetrics: GoalWithMetrics[] = [];
      const goals = goalsRes.data || [];

      for (const goal of goals) {
        const goalStartDate = new Date(goal.start_date);
        const goalEndDate = new Date(goal.end_date);

        // Calculate current week boundaries based on goal start date
        const now = new Date();
        const daysSinceStart = Math.floor((now.getTime() - goalStartDate.getTime()) / (1000 * 60 * 60 * 24));
        const currentWeekNumber = Math.floor(daysSinceStart / 7);
        const weekStartDate = new Date(goalStartDate.getTime() + (currentWeekNumber * 7 * 24 * 60 * 60 * 1000));
        const weekEndDate = new Date(weekStartDate.getTime() + (7 * 24 * 60 * 60 * 1000));

        let totalMeetings = 0;
        let totalCalls = 0;
        let meetingsThisWeek = 0;
        let callsThisWeek = 0;

        // Fetch interactions within goal date range
        const { data: interactions } = await supabase
          .from("interactions")
          .select("interaction_type, occurred_at")
          .gte("occurred_at", goalStartDate.toISOString())
          .lte("occurred_at", goalEndDate.toISOString());

        if (interactions) {
          for (const interaction of interactions) {
            const occurredAt = new Date(interaction.occurred_at);
            const isMeeting = interaction.interaction_type === "meeting";
            const isCall = interaction.interaction_type === "call" ||
                          interaction.interaction_type === "phone_call";

            // Count totals
            if (isMeeting) totalMeetings++;
            if (isCall) totalCalls++;

            // Count this week
            if (occurredAt >= weekStartDate && occurredAt < weekEndDate) {
              if (isMeeting) meetingsThisWeek++;
              if (isCall) callsThisWeek++;
            }
          }
        }

        goalsWithMetrics.push({
          goal,
          currentSupport: currentMonthly,
          totalMeetings,
          totalCalls,
          meetingsThisWeek,
          callsThisWeek,
        });
      }

      setAllGoals(goalsWithMetrics);

      // Set primary goal data (first active goal) for backward compatibility
      const activeGoal = goalsWithMetrics.find(g => g.goal.status === "active");
      if (activeGoal) {
        setGoalData(activeGoal);
      } else {
        setGoalData({
          goal: null,
          currentSupport: currentMonthly,
          totalMeetings: 0,
          totalCalls: 0,
          meetingsThisWeek: 0,
          callsThisWeek: 0,
        });
      }
    } catch (error) {
      console.error("Error fetching support data:", error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchData();
  }, [fetchData]);

  const formatCurrency = (cents: number) => {
    return `$${(cents / 100).toLocaleString()}`;
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const openGoalDetail = (goalWithMetrics: GoalWithMetrics) => {
    setSelectedGoal(goalWithMetrics);
    goalSheetRef.current?.open();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "#22c55e";
      case "paid": return "#3b82f6";
      case "cancelled": return "#ef4444";
      default: return "#6b7280";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "active": return <TrendingUp size={12} color="#22c55e" strokeWidth={2} />;
      case "paid": return <CheckCircle2 size={12} color="#3b82f6" strokeWidth={2} />;
      case "cancelled": return <XCircle size={12} color="#ef4444" strokeWidth={2} />;
      default: return null;
    }
  };

  const formatTransactionDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  const getChangeColor = (type: SupporterChange["type"]) => {
    switch (type) {
      case "new": return "#22c55e";
      case "increased": return "#3b82f6";
      case "decreased": return "#f97316";
      case "stopped": return "#ef4444";
      default: return "#6b7280";
    }
  };

  const getChangeIcon = (type: SupporterChange["type"]) => {
    switch (type) {
      case "new": return <UserPlus size={16} color="#22c55e" strokeWidth={2} />;
      case "increased": return <ArrowUpRight size={16} color="#3b82f6" strokeWidth={2} />;
      case "decreased": return <ArrowDownRight size={16} color="#f97316" strokeWidth={2} />;
      case "stopped": return <XCircle size={16} color="#ef4444" strokeWidth={2} />;
      default: return null;
    }
  };

  const getChangeDescription = (change: SupporterChange) => {
    switch (change.type) {
      case "new": return "New supporter this month";
      case "increased":
        return `Increased from ${formatCurrency(change.previousAmount || 0)} to ${formatCurrency(change.currentAmount || 0)}`;
      case "decreased":
        return `Decreased from ${formatCurrency(change.previousAmount || 0)} to ${formatCurrency(change.currentAmount || 0)}`;
      case "stopped": return "Stopped giving";
      default: return "";
    }
  };

  // Activity Feed helpers
  const getActivityColor = (type: ActivityItem["type"]) => {
    switch (type) {
      case "new_supporter": return "#22c55e";
      case "increased": return "#3b82f6";
      case "decreased": return "#f97316";
      case "stopped": return "#ef4444";
      case "gift": return "#8b5cf6";
      case "failed": return "#ef4444";
      case "canceled": return "#6b7280";
      case "lapsed": return "#f97316";
      default: return "#6b7280";
    }
  };

  const getActivityIcon = (type: ActivityItem["type"]) => {
    switch (type) {
      case "new_supporter": return <UserPlus size={16} color="#22c55e" strokeWidth={2} />;
      case "increased": return <ArrowUpRight size={16} color="#3b82f6" strokeWidth={2} />;
      case "decreased": return <ArrowDownRight size={16} color="#f97316" strokeWidth={2} />;
      case "stopped": return <XCircle size={16} color="#ef4444" strokeWidth={2} />;
      case "gift": return <DollarSign size={16} color="#8b5cf6" strokeWidth={2} />;
      case "failed": return <AlertTriangle size={16} color="#ef4444" strokeWidth={2} />;
      case "canceled": return <Ban size={16} color="#6b7280" strokeWidth={2} />;
      case "lapsed": return <UserMinus size={16} color="#f97316" strokeWidth={2} />;
      default: return null;
    }
  };

  const getActivityDescription = (activity: ActivityItem) => {
    switch (activity.type) {
      case "new_supporter":
        return "Became a new supporter";
      case "increased":
        return `Increased giving: ${formatCurrency(activity.previousAmount || 0)} → ${formatCurrency(activity.currentAmount || 0)}/mo`;
      case "decreased":
        return `Decreased giving: ${formatCurrency(activity.previousAmount || 0)} → ${formatCurrency(activity.currentAmount || 0)}/mo`;
      case "stopped":
        return `Stopped giving (was ${formatCurrency(activity.previousAmount || 0)}/mo)`;
      case "gift":
        return `Gave ${formatCurrency(activity.amount || 0)} (${activity.frequency === "monthly" ? "Monthly" : "One-time"})`;
      case "failed":
        return `Gift failed: ${formatCurrency(activity.amount || 0)}`;
      case "canceled":
        return `Gift canceled: ${formatCurrency(activity.amount || 0)}`;
      case "lapsed":
        return "Supporter lapsed";
      default:
        return "";
    }
  };

  const formatActivityDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} week${Math.floor(days / 7) > 1 ? "s" : ""} ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, themedStyles.container]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    );
  }

  const progressPercent = goalData.goal?.target_support_cents
    ? Math.min(100, (goalData.currentSupport / goalData.goal.target_support_cents) * 100)
    : 0;

  // Calculate progress for a specific goal
  const getGoalProgress = (goalWithMetrics: GoalWithMetrics) => {
    const { goal, currentSupport } = goalWithMetrics;
    return goal.target_support_cents > 0
      ? Math.min(100, (currentSupport / goal.target_support_cents) * 100)
      : 0;
  };

  // Render Support Tab Content
  const renderSupportContent = () => (
    <>
      {/* KPI Cards */}
      <View style={styles.kpiSection}>
        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={[styles.kpiCard, themedStyles.card, styles.kpiCardGreen]}
            activeOpacity={0.7}
          >
            <RefreshCw size={20} color="#22c55e" strokeWidth={2} />
            <Text style={[styles.kpiValue, { color: "#22c55e" }]}>
              {formatCurrency(stats.recurringThisMonth)}
            </Text>
            <Text style={[styles.kpiLabel, themedStyles.cardSubtext]}>Recurring</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.kpiCard, themedStyles.card, styles.kpiCardBlue]}
            activeOpacity={0.7}
          >
            <DollarSign size={20} color="#3b82f6" strokeWidth={2} />
            <Text style={[styles.kpiValue, { color: "#3b82f6" }]}>
              {formatCurrency(stats.oneTimeThisMonth)}
            </Text>
            <Text style={[styles.kpiLabel, themedStyles.cardSubtext]}>One-Time</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.kpiRow}>
          <TouchableOpacity
            style={[styles.kpiCard, themedStyles.card, styles.kpiCardPurple]}
            activeOpacity={0.7}
            onPress={() => router.push({ pathname: "/(tabs)/people", params: { type: "supporter" } })}
          >
            <Users size={20} color="#8b5cf6" strokeWidth={2} />
            <Text style={[styles.kpiValue, { color: "#8b5cf6" }]}>
              {stats.activeSupporters}
            </Text>
            <Text style={[styles.kpiLabel, themedStyles.cardSubtext]}>Active</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.kpiCard, themedStyles.card, styles.kpiCardOrange]}
            activeOpacity={0.7}
          >
            <Clock size={20} color="#f97316" strokeWidth={2} />
            <Text style={[styles.kpiValue, { color: "#f97316" }]}>
              {stats.pendingGifts}
            </Text>
            <Text style={[styles.kpiLabel, themedStyles.cardSubtext]}>Pending</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Monthly Comparison - Progress Circle Charts */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>
            Monthly Giving
          </Text>
          {organization?.monthly_goal && (
            <Text style={[styles.goalHint, themedStyles.cardSubtext]}>
              Goal: {formatCurrency(organization.monthly_goal)}
            </Text>
          )}
        </View>
        <View style={[styles.monthlyGivingCard, themedStyles.card]}>
          <View style={styles.monthlyGivingRow}>
            {/* Last Month */}
            <GoalDonut
              current={monthlyComparison.lastMonth}
              goal={organization?.monthly_goal || monthlyComparison.avgMonthly || 100000}
              label="Last Month"
              size="small"
              color="#8b5cf6"
              showPercentage={false}
            />

            {/* This Month - Featured/Larger */}
            <View style={styles.monthlyGivingItemFeatured}>
              <GoalDonut
                current={monthlyComparison.thisMonth}
                goal={organization?.monthly_goal || monthlyComparison.avgMonthly || 100000}
                label="This Month"
                size="large"
                color="#22c55e"
                showPercentage={false}
              />
              {monthlyComparison.thisMonth >= monthlyComparison.lastMonth ? (
                <View style={styles.trendBadge}>
                  <TrendingUp size={12} color="#22c55e" strokeWidth={2.5} />
                </View>
              ) : (
                <View style={[styles.trendBadge, { backgroundColor: "#f9731615" }]}>
                  <TrendingDown size={12} color="#f97316" strokeWidth={2.5} />
                </View>
              )}
            </View>

            {/* Average */}
            <GoalDonut
              current={monthlyComparison.avgMonthly}
              goal={organization?.monthly_goal || monthlyComparison.avgMonthly || 100000}
              label="6-Mo Avg"
              size="small"
              color="#3b82f6"
              showPercentage={false}
            />
          </View>
        </View>
      </View>

      {/* Activity Feed */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>
            Activity Feed
          </Text>
        </View>
        {activityFeed.length > 0 ? (
          <View style={[styles.activityFeedContainer, themedStyles.card]}>
            {activityFeed.map((activity, index) => (
              <TouchableOpacity
                key={activity.id}
                style={[
                  styles.activityItem,
                  index < activityFeed.length - 1 && styles.activityItemBorder,
                ]}
                onPress={() => router.push(`/(tabs)/people/${activity.personId}`)}
                activeOpacity={0.7}
              >
                <View style={styles.activityTimeline}>
                  <View style={[styles.activityDot, { backgroundColor: getActivityColor(activity.type) }]} />
                  {index < activityFeed.length - 1 && (
                    <View style={[styles.activityLine, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]} />
                  )}
                </View>
                <View style={[styles.activityIconContainer, { backgroundColor: getActivityColor(activity.type) + "15" }]}>
                  {getActivityIcon(activity.type)}
                </View>
                <View style={styles.activityContent}>
                  <Text style={[styles.activityName, themedStyles.cardText]} numberOfLines={1}>
                    {activity.personName}
                  </Text>
                  <Text style={[styles.activityDescription, themedStyles.cardSubtext]} numberOfLines={1}>
                    {getActivityDescription(activity)}
                  </Text>
                </View>
                <Text style={[styles.activityDate, themedStyles.cardSubtext]}>
                  {formatActivityDate(activity.date)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={[styles.emptySection, themedStyles.card]}>
            <Sparkles size={24} color={colors.textTertiary} strokeWidth={1.5} />
            <Text style={[styles.emptySectionText, themedStyles.cardSubtext]}>
              No recent activity to show
            </Text>
          </View>
        )}
      </View>

      {/* Thank You Queue */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>
            Thank You Queue
          </Text>
        </View>
        {thankYouQueue.length > 0 ? (
          <View style={[styles.thankYouList, themedStyles.card]}>
            {thankYouQueue.slice(0, 5).map((item, index) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.thankYouItem,
                  index < thankYouQueue.slice(0, 5).length - 1 && styles.thankYouItemBorder,
                ]}
                onPress={() => router.push(`/(tabs)/people/${item.personId}`)}
                activeOpacity={0.7}
              >
                <View style={[styles.thankYouIcon, { backgroundColor: "#ec489915" }]}>
                  <Gift size={16} color="#ec4899" strokeWidth={2} />
                </View>
                <View style={styles.thankYouContent}>
                  <Text style={[styles.thankYouName, themedStyles.cardText]} numberOfLines={1}>
                    {item.personName}
                  </Text>
                  <Text style={[styles.thankYouMeta, themedStyles.cardSubtext]}>
                    {formatCurrency(item.amount)} • {formatTransactionDate(item.date)}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.thankYouAction, { backgroundColor: "#ec489915" }]}
                  onPress={() => {
                    // Navigate to compose message
                    router.push({
                      pathname: "/(tabs)/messages",
                      params: { personId: item.personId, template: "thank_you" }
                    });
                  }}
                >
                  <MessageSquare size={14} color="#ec4899" strokeWidth={2} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={[styles.emptySection, themedStyles.card]}>
            <Heart size={24} color={colors.textTertiary} strokeWidth={1.5} />
            <Text style={[styles.emptySectionText, themedStyles.cardSubtext]}>
              No gifts to thank yet this week
            </Text>
          </View>
        )}
      </View>

      {/* Recent Transactions */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, themedStyles.sectionTitle]}>
          Recent Gifts
        </Text>
        {recentTransactions.length > 0 ? (
          <View style={[styles.transactionsList, themedStyles.card]}>
            {recentTransactions.slice(0, 5).map((txn, index) => (
              <TouchableOpacity
                key={txn.id}
                style={[
                  styles.transactionItem,
                  index < recentTransactions.slice(0, 5).length - 1 && styles.transactionItemBorder,
                ]}
                onPress={() => txn.personId && router.push(`/(tabs)/people/${txn.personId}`)}
                activeOpacity={0.7}
              >
                <View style={styles.transactionLeft}>
                  <Text style={[styles.transactionName, themedStyles.cardText]} numberOfLines={1}>
                    {txn.personName}
                  </Text>
                  <Text style={[styles.transactionMeta, themedStyles.cardSubtext]}>
                    {formatTransactionDate(txn.date)} • {txn.frequency === "monthly" ? "Monthly" : "One-time"}
                  </Text>
                </View>
                <Text style={[styles.transactionAmount, { color: "#22c55e" }]}>
                  +{formatCurrency(txn.amount)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={[styles.emptySection, themedStyles.card]}>
            <DollarSign size={24} color={colors.textTertiary} strokeWidth={1.5} />
            <Text style={[styles.emptySectionText, themedStyles.cardSubtext]}>
              No gifts recorded yet
            </Text>
          </View>
        )}
      </View>

    </>
  );

  // Calculate pace for active goal with projected finish date
  const getPaceInfo = () => {
    const activeGoal = allGoals.find(g => g.goal.status === "active");
    if (!activeGoal) return null;

    const { goal, currentSupport, totalMeetings } = activeGoal;
    const now = new Date();
    const startDate = new Date(goal.start_date);
    const endDate = new Date(goal.end_date);

    // Calculate week info
    const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const totalWeeks = Math.ceil(totalDays / 7);
    const daysElapsed = Math.ceil((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const currentWeek = Math.min(Math.max(Math.ceil(daysElapsed / 7), 1), totalWeeks);

    // Calculate God Ask targets
    const fundingGap = Math.max(0, goal.target_support_cents - currentSupport);
    const avgGift = goal.avg_gift_cents || 5000;
    const commitRate = goal.commit_rate || 0.5;
    const partnersNeeded = Math.ceil(fundingGap / avgGift);
    const appointmentsNeeded = Math.ceil(partnersNeeded / commitRate);

    // Calculate projected completion based on meetings pace
    const avgMeetingsPerWeek = currentWeek > 0 ? totalMeetings / currentWeek : 0;
    const remainingMeetings = Math.max(appointmentsNeeded - totalMeetings, 0);

    let projectedDate: Date | null = null;
    let weeksAheadOrBehind = 0;

    if (avgMeetingsPerWeek > 0) {
      const weeksToComplete = Math.ceil(remainingMeetings / avgMeetingsPerWeek);
      const projectedCompletionWeek = currentWeek + weeksToComplete;

      // Calculate projected date
      projectedDate = new Date(startDate);
      projectedDate.setDate(startDate.getDate() + (projectedCompletionWeek * 7));

      // Calculate weeks ahead/behind
      const diffDays = Math.round((projectedDate.getTime() - endDate.getTime()) / (1000 * 60 * 60 * 24));
      weeksAheadOrBehind = Math.round(diffDays / 7);
    }

    // Determine status
    const isAhead = weeksAheadOrBehind <= 0;
    const isOnTrack = Math.abs(weeksAheadOrBehind) <= 1;

    // Format projected date
    const projectedDateStr = projectedDate
      ? projectedDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : "—";

    // Generate status text
    let statusText = "";
    if (isOnTrack) {
      statusText = "On track";
    } else if (isAhead) {
      statusText = `${Math.abs(weeksAheadOrBehind)} week${Math.abs(weeksAheadOrBehind) !== 1 ? "s" : ""} early`;
    } else {
      statusText = `${weeksAheadOrBehind} week${weeksAheadOrBehind !== 1 ? "s" : ""} behind`;
    }

    return {
      isAhead: isAhead || isOnTrack,
      projectedDate: projectedDateStr,
      statusText,
      goalName: goal.name,
    };
  };

  const paceInfo = getPaceInfo();

  // Render Goals Tab Content
  const renderGoalsContent = () => (
    <View style={styles.goalsContainer}>
      {/* Pace Alert Banner */}
      {paceInfo && (
        <View style={[
          styles.paceAlert,
          { backgroundColor: paceInfo.isAhead ? "#22c55e15" : "#f9731615" },
          { borderColor: paceInfo.isAhead ? "#22c55e40" : "#f9731640" },
        ]}>
          {paceInfo.isAhead ? (
            <TrendingUp size={20} color="#22c55e" strokeWidth={2} />
          ) : (
            <TrendingDown size={20} color="#f97316" strokeWidth={2} />
          )}
          <View style={styles.paceAlertContent}>
            <Text style={[styles.paceAlertTitle, { color: paceInfo.isAhead ? "#22c55e" : "#f97316" }]}>
              Projected Finish: {paceInfo.projectedDate}
            </Text>
            <Text style={[styles.paceAlertAmount, themedStyles.cardSubtext]}>
              {paceInfo.statusText} • {paceInfo.goalName}
            </Text>
          </View>
        </View>
      )}

      {allGoals.length === 0 ? (
        <View style={styles.emptyGoals}>
          <Target size={48} color={colors.textTertiary} strokeWidth={1.5} />
          <Text style={[styles.emptyGoalsTitle, themedStyles.cardText]}>No Goals Yet</Text>
          <Text style={[styles.emptyGoalsSubtitle, themedStyles.cardSubtext]}>
            Create a goal in the web app to track your support raising progress
          </Text>
        </View>
      ) : (
        <View style={styles.goalsList}>
          {allGoals.map((goalWithMetrics) => {
            const { goal } = goalWithMetrics;
            const progress = getGoalProgress(goalWithMetrics);
            const statusColor = getStatusColor(goal.status);

            return (
              <TouchableOpacity
                key={goal.id}
                style={[styles.goalListCard, themedStyles.card]}
                onPress={() => openGoalDetail(goalWithMetrics)}
                activeOpacity={0.7}
              >
                <View style={styles.goalListHeader}>
                  <View style={styles.goalListTitleRow}>
                    <Target size={18} color={statusColor} strokeWidth={2} />
                    <Text style={[styles.goalListName, themedStyles.cardText]} numberOfLines={1}>
                      {goal.name}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: `${statusColor}15` }]}>
                    {getStatusIcon(goal.status)}
                    <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                      {goal.status.charAt(0).toUpperCase() + goal.status.slice(1)}
                    </Text>
                  </View>
                </View>

                <View style={styles.goalListProgress}>
                  <View style={styles.goalListAmounts}>
                    <Text style={[styles.goalListCurrent, { color: statusColor }]}>
                      {formatCurrency(goalWithMetrics.currentSupport)}
                    </Text>
                    <Text style={[styles.goalListTarget, themedStyles.cardSubtext]}>
                      / {formatCurrency(goal.target_support_cents)}
                    </Text>
                  </View>
                  <Text style={[styles.goalListPercent, { color: statusColor }]}>
                    {Math.round(progress)}%
                  </Text>
                </View>

                <View style={[styles.goalListProgressBar, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]}>
                  <View
                    style={[
                      styles.goalListProgressFill,
                      { width: `${progress}%`, backgroundColor: statusColor },
                    ]}
                  />
                </View>

                <View style={styles.goalListFooter}>
                  <View style={styles.goalListDates}>
                    <Calendar size={12} color={colors.textTertiary} strokeWidth={2} />
                    <Text style={[styles.goalListDateText, themedStyles.cardSubtext]}>
                      {formatDate(goal.start_date)} - {formatDate(goal.end_date)}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={colors.textTertiary} strokeWidth={2} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, themedStyles.container]}>
      {/* Segmented Control */}
      <View style={styles.segmentedControlContainer}>
        <View style={[styles.segmentedControl, { backgroundColor: isDark ? "#1c1c1e" : "#e5e7eb" }]}>
          <TouchableOpacity
            style={[
              styles.segmentButton,
              activeTab === "support" && [styles.segmentButtonActive, { backgroundColor: isDark ? "#2c2c2e" : "#fff" }],
            ]}
            onPress={() => setActiveTab("support")}
            activeOpacity={0.7}
          >
            <DollarSign
              size={16}
              color={activeTab === "support" ? colors.tint : colors.textSecondary}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.segmentButtonText,
                { color: activeTab === "support" ? colors.tint : colors.textSecondary },
                activeTab === "support" && styles.segmentButtonTextActive,
              ]}
            >
              Support
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentButton,
              activeTab === "goals" && [styles.segmentButtonActive, { backgroundColor: isDark ? "#2c2c2e" : "#fff" }],
            ]}
            onPress={() => setActiveTab("goals")}
            activeOpacity={0.7}
          >
            <Target
              size={16}
              color={activeTab === "goals" ? colors.tint : colors.textSecondary}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.segmentButtonText,
                { color: activeTab === "goals" ? colors.tint : colors.textSecondary },
                activeTab === "goals" && styles.segmentButtonTextActive,
              ]}
            >
              Goals
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
      >
        {activeTab === "support" ? renderSupportContent() : renderGoalsContent()}
      </ScrollView>

      {/* Goal Detail Sheet */}
      <GoalDetailSheet
        ref={goalSheetRef}
        goal={selectedGoal?.goal || goalData.goal}
        currentSupport={selectedGoal?.currentSupport || goalData.currentSupport}
        totalMeetings={selectedGoal?.totalMeetings || goalData.totalMeetings}
        totalCalls={selectedGoal?.totalCalls || goalData.totalCalls}
        meetingsThisWeek={selectedGoal?.meetingsThisWeek || goalData.meetingsThisWeek}
        callsThisWeek={selectedGoal?.callsThisWeek || goalData.callsThisWeek}
      />

      {/* Android Action Sheet Modal */}
      {Platform.OS === "android" && (
        <Modal
          visible={actionSheetVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setActionSheetVisible(false)}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => setActionSheetVisible(false)}
          >
            <View style={[styles.actionSheetContainer, { backgroundColor: isDark ? "#2c2c2e" : "#fff" }]}>
              <View style={styles.actionSheetHeader}>
                <Text style={[styles.actionSheetTitle, { color: colors.text }]}>Quick Actions</Text>
                <TouchableOpacity onPress={() => setActionSheetVisible(false)}>
                  <X size={24} color={colors.textSecondary} strokeWidth={2} />
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={styles.actionSheetItem}
                onPress={() => {
                  setActionSheetVisible(false);
                  router.push({ pathname: "/(tabs)/people", params: { action: "add" } });
                }}
              >
                <View style={[styles.actionSheetIcon, { backgroundColor: "#22c55e15" }]}>
                  <UserPlus size={20} color="#22c55e" strokeWidth={2} />
                </View>
                <Text style={[styles.actionSheetItemText, { color: colors.text }]}>Add Person</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionSheetItem}
                onPress={() => {
                  setActionSheetVisible(false);
                  router.push({ pathname: "/(tabs)/assistant", params: { prompt: "Log a call" } });
                }}
              >
                <View style={[styles.actionSheetIcon, { backgroundColor: "#3b82f615" }]}>
                  <Phone size={20} color="#3b82f6" strokeWidth={2} />
                </View>
                <Text style={[styles.actionSheetItemText, { color: colors.text }]}>Log Call</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionSheetItem}
                onPress={() => {
                  setActionSheetVisible(false);
                  router.push({ pathname: "/(tabs)/assistant", params: { prompt: "Log a meeting" } });
                }}
              >
                <View style={[styles.actionSheetIcon, { backgroundColor: "#8b5cf615" }]}>
                  <Handshake size={20} color="#8b5cf6" strokeWidth={2} />
                </View>
                <Text style={[styles.actionSheetItemText, { color: colors.text }]}>Log Meeting</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Modal>
      )}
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
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    paddingBottom: 16,
  },
  kpiSection: {
    padding: 16,
    gap: 12,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 12,
  },
  kpiCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  kpiCardGreen: {
    borderColor: "#22c55e30",
  },
  kpiCardBlue: {
    borderColor: "#3b82f630",
  },
  kpiCardPurple: {
    borderColor: "#8b5cf630",
  },
  kpiCardOrange: {
    borderColor: "#f9731630",
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: "700",
  },
  kpiLabel: {
    fontSize: 13,
  },
  section: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  goalCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: 12,
  },
  goalCurrent: {
    fontSize: 28,
    fontWeight: "700",
  },
  goalTarget: {
    fontSize: 16,
    marginLeft: 4,
  },
  progressBarContainer: {
    height: 12,
    backgroundColor: "#e2e8f0",
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 8,
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#22c55e",
    borderRadius: 6,
  },
  progressText: {
    fontSize: 14,
  },
  goalFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  goalTapHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  goalTapHintText: {
    fontSize: 13,
    fontWeight: "500",
  },
  alertsContainer: {
    gap: 8,
  },
  alertCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    gap: 12,
  },
  alertCardRed: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  alertCardOrange: {
    backgroundColor: "#fff7ed",
    borderWidth: 1,
    borderColor: "#fed7aa",
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#ef4444",
  },
  alertSubtitle: {
    fontSize: 13,
    color: "#6b7280",
    marginTop: 2,
  },
  // Segmented Control
  segmentedControlContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  segmentedControl: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 3,
  },
  segmentButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  segmentButtonActive: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentButtonText: {
    fontSize: 14,
    fontWeight: "500",
  },
  segmentButtonTextActive: {
    fontWeight: "600",
  },
  // Goal Name in Support tab
  goalName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },
  // Goals Tab
  goalsContainer: {
    flex: 1,
    padding: 16,
  },
  goalsList: {
    gap: 12,
  },
  goalListCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  goalListHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  goalListTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  goalListName: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  goalListProgress: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 8,
  },
  goalListAmounts: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  goalListCurrent: {
    fontSize: 22,
    fontWeight: "700",
  },
  goalListTarget: {
    fontSize: 14,
    marginLeft: 4,
  },
  goalListPercent: {
    fontSize: 16,
    fontWeight: "600",
  },
  goalListProgressBar: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 12,
  },
  goalListProgressFill: {
    height: "100%",
    borderRadius: 4,
  },
  goalListFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  goalListDates: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  goalListDateText: {
    fontSize: 12,
  },
  // Empty Goals State
  emptyGoals: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 12,
  },
  emptyGoalsTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 8,
  },
  emptyGoalsSubtitle: {
    fontSize: 14,
    textAlign: "center",
    paddingHorizontal: 40,
  },
  // Monthly Giving - Progress Circle Charts
  monthlyGivingCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  monthlyGivingRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-end",
  },
  monthlyGivingItemFeatured: {
    marginTop: -8,
    position: "relative",
  },
  goalHint: {
    fontSize: 12,
    fontWeight: "500",
  },
  trendBadge: {
    position: "absolute",
    bottom: 28,
    right: -4,
    backgroundColor: "#22c55e15",
    borderRadius: 10,
    padding: 4,
  },
  // Recent Transactions
  transactionsList: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  transactionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
  },
  transactionItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f020",
  },
  transactionLeft: {
    flex: 1,
    marginRight: 12,
  },
  transactionName: {
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 2,
  },
  transactionMeta: {
    fontSize: 12,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: "600",
  },
  // Supporter Changes
  changesContainer: {
    gap: 8,
  },
  changeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  changeIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  changeContent: {
    flex: 1,
  },
  changeName: {
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 2,
  },
  changeDescription: {
    fontSize: 12,
  },
  // Pace Alert
  paceAlert: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  paceAlertContent: {
    flex: 1,
  },
  paceAlertTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 2,
  },
  paceAlertAmount: {
    fontSize: 13,
  },
  // Activity Feed
  activityFeedContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  activityItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  activityItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(128, 128, 128, 0.1)",
  },
  activityTimeline: {
    width: 12,
    alignItems: "center",
    position: "relative",
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    zIndex: 1,
  },
  activityLine: {
    position: "absolute",
    top: 8,
    width: 2,
    height: 44,
  },
  activityIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  activityContent: {
    flex: 1,
    marginRight: 8,
  },
  activityName: {
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 2,
  },
  activityDescription: {
    fontSize: 12,
  },
  activityDate: {
    fontSize: 11,
  },
  // Empty states
  emptySection: {
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptySectionText: {
    fontSize: 14,
    textAlign: "center",
  },
  // Thank You Queue
  thankYouList: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  thankYouItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    gap: 12,
  },
  thankYouItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(128, 128, 128, 0.1)",
  },
  thankYouIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  thankYouContent: {
    flex: 1,
  },
  thankYouName: {
    fontSize: 15,
    fontWeight: "500",
    marginBottom: 2,
  },
  thankYouMeta: {
    fontSize: 12,
  },
  thankYouAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  // Header Buttons
  headerButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  // Android Action Sheet
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  actionSheetContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 34,
  },
  actionSheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(128, 128, 128, 0.2)",
  },
  actionSheetTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  actionSheetItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 16,
  },
  actionSheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  actionSheetItemText: {
    fontSize: 16,
    fontWeight: "500",
  },
});
