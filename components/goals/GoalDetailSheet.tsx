import { useCallback, forwardRef, useImperativeHandle, useRef, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
} from "react-native";
import BottomSheet, { BottomSheetView, BottomSheetBackdrop, BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Target, TrendingUp, Users, Phone, Calendar, ChevronRight } from "lucide-react-native";
import { Goal } from "@/types/database";
import { useTheme } from "@/hooks/useTheme";

interface GoalDetailSheetProps {
  goal: Goal | null;
  currentSupport: number;
  totalMeetings: number;
  totalCalls: number;
  meetingsThisWeek: number;
  callsThisWeek: number;
}

export interface GoalDetailSheetRef {
  open: () => void;
  close: () => void;
}

const GoalDetailSheet = forwardRef<GoalDetailSheetRef, GoalDetailSheetProps>(
  ({ goal, currentSupport, totalMeetings, totalCalls, meetingsThisWeek, callsThisWeek }, ref) => {
    const bottomSheetRef = useRef<BottomSheet>(null);
    const { colors, isDark } = useTheme();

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

    // Calculate goal metrics
    const metrics = useMemo(() => {
      if (!goal) return null;

      const now = new Date();
      const startDate = new Date(goal.start_date);
      const endDate = new Date(goal.end_date);

      // Calculate weeks
      const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      const totalWeeks = Math.ceil(totalDays / 7);
      const daysSinceStart = Math.max(0, Math.ceil((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
      const currentWeek = Math.min(totalWeeks, Math.ceil(daysSinceStart / 7) || 1);
      const weeksRemaining = Math.max(0, totalWeeks - currentWeek);

      // Funding calculations
      const fundingGap = Math.max(0, goal.target_support_cents - currentSupport);
      const progressPercent = goal.target_support_cents > 0
        ? Math.min(100, (currentSupport / goal.target_support_cents) * 100)
        : 0;

      // God Ask calculations
      const avgGift = goal.avg_gift_cents || 5000; // Default $50
      const commitRate = goal.commit_rate || 0.5;
      const scheduleRate = goal.schedule_rate || 0.5;
      const answerRate = goal.answer_rate || 0.33;

      const partnersNeeded = fundingGap > 0 ? Math.ceil(fundingGap / avgGift) : 0;
      const appointmentsNeeded = Math.ceil(partnersNeeded / commitRate);
      const conversationsNeeded = Math.ceil(appointmentsNeeded / scheduleRate);
      const callsNeeded = Math.ceil(conversationsNeeded / answerRate);

      // Weekly targets
      const weeklyMeetings = weeksRemaining > 0 ? Math.ceil(appointmentsNeeded / weeksRemaining) : appointmentsNeeded;
      const weeklyCalls = weeksRemaining > 0 ? Math.ceil(callsNeeded / weeksRemaining) : callsNeeded;

      return {
        currentWeek,
        totalWeeks,
        weeksRemaining,
        fundingGap,
        progressPercent,
        partnersNeeded,
        appointmentsNeeded,
        conversationsNeeded,
        callsNeeded,
        weeklyMeetings,
        weeklyCalls,
        startDate,
        endDate,
      };
    }, [goal, currentSupport]);

    const formatCurrency = (cents: number) => {
      return `$${(cents / 100).toLocaleString()}`;
    };

    const formatDate = (date: Date) => {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    };

    const themedStyles = useMemo(() => ({
      background: { backgroundColor: isDark ? "#1c1c1e" : "#fff" },
      text: { color: colors.text },
      subtext: { color: colors.textSecondary },
      card: {
        backgroundColor: isDark ? "#2c2c2e" : "#f8fafc",
        borderColor: isDark ? "#38383a" : "#e2e8f0",
      },
    }), [colors, isDark]);

    if (!goal || !metrics) {
      return null;
    }

    return (
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={["85%"]}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={[styles.bottomSheetBackground, themedStyles.background]}
        handleIndicatorStyle={[styles.handleIndicator, { backgroundColor: isDark ? "#48484a" : "#d1d5db" }]}
      >
        <BottomSheetScrollView style={styles.contentContainer}>
          {/* Header */}
          <View style={styles.header}>
            <Target size={24} color={colors.tint} strokeWidth={2} />
            <Text style={[styles.goalName, themedStyles.text]}>{goal.name}</Text>
          </View>

          {/* Week Progress */}
          <View style={[styles.weekBadge, { backgroundColor: `${colors.tint}15` }]}>
            <Calendar size={14} color={colors.tint} strokeWidth={2} />
            <Text style={[styles.weekText, { color: colors.tint }]}>
              Week {metrics.currentWeek} of {metrics.totalWeeks}
            </Text>
            <Text style={[styles.weekDates, themedStyles.subtext]}>
              {formatDate(metrics.startDate)} - {formatDate(metrics.endDate)}
            </Text>
          </View>

          {/* Funding Progress */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.text]}>Funding Progress</Text>

            <View style={[styles.progressCard, themedStyles.card]}>
              {/* Progress Circle */}
              <View style={styles.progressCircleContainer}>
                <View style={[styles.progressCircle, { borderColor: isDark ? "#38383a" : "#e2e8f0" }]}>
                  <View
                    style={[
                      styles.progressCircleFill,
                      {
                        height: `${metrics.progressPercent}%`,
                        backgroundColor: "#22c55e",
                      }
                    ]}
                  />
                  <View style={styles.progressCircleContent}>
                    <Text style={[styles.progressPercent, { color: "#22c55e" }]}>
                      {Math.round(metrics.progressPercent)}%
                    </Text>
                  </View>
                </View>
              </View>

              {/* Progress Stats */}
              <View style={styles.progressStats}>
                <View style={styles.progressStat}>
                  <Text style={[styles.progressStatLabel, themedStyles.subtext]}>Started at</Text>
                  <Text style={[styles.progressStatValue, themedStyles.subtext]}>
                    {formatCurrency(goal.starting_support_cents)}
                  </Text>
                </View>
                <View style={styles.progressStat}>
                  <Text style={[styles.progressStatLabel, themedStyles.subtext]}>Current</Text>
                  <Text style={[styles.progressStatValue, { color: "#22c55e" }]}>
                    {formatCurrency(currentSupport)}
                    {currentSupport > goal.starting_support_cents && (
                      <Text style={{ color: "#22c55e", fontSize: 12 }}>
                        {" "}(+{formatCurrency(currentSupport - goal.starting_support_cents)})
                      </Text>
                    )}
                  </Text>
                </View>
                <View style={styles.progressStat}>
                  <Text style={[styles.progressStatLabel, themedStyles.subtext]}>Target</Text>
                  <Text style={[styles.progressStatValue, themedStyles.text]}>
                    {formatCurrency(goal.target_support_cents)}
                  </Text>
                </View>
                <View style={styles.progressStat}>
                  <Text style={[styles.progressStatLabel, themedStyles.subtext]}>Still needed</Text>
                  <Text style={[styles.progressStatValue, { color: metrics.fundingGap > 0 ? "#f97316" : "#22c55e" }]}>
                    {metrics.fundingGap > 0 ? formatCurrency(metrics.fundingGap) : "Goal reached!"}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* God Ask Breakdown */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.text]}>God Ask Breakdown</Text>

            <View style={[styles.funnelCard, themedStyles.card]}>
              {/* Summary Row */}
              <View style={styles.funnelSummary}>
                <View style={styles.funnelSummaryItem}>
                  <Users size={20} color="#8b5cf6" strokeWidth={2} />
                  <Text style={[styles.funnelSummaryValue, { color: "#8b5cf6" }]}>
                    {metrics.partnersNeeded}
                  </Text>
                  <Text style={[styles.funnelSummaryLabel, themedStyles.subtext]}>
                    Partners Needed
                  </Text>
                </View>
                <View style={[styles.funnelDivider, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]} />
                <View style={styles.funnelSummaryItem}>
                  <Target size={20} color="#3b82f6" strokeWidth={2} />
                  <Text style={[styles.funnelSummaryValue, { color: "#3b82f6" }]}>
                    {metrics.appointmentsNeeded}
                  </Text>
                  <Text style={[styles.funnelSummaryLabel, themedStyles.subtext]}>
                    Meetings Needed
                  </Text>
                </View>
              </View>

              {/* Funnel Steps */}
              <View style={styles.funnelSteps}>
                <View style={styles.funnelStep}>
                  <View style={[styles.funnelStepDot, { backgroundColor: "#ef4444" }]} />
                  <Text style={[styles.funnelStepText, themedStyles.text]}>
                    {metrics.callsNeeded} phone calls
                  </Text>
                  <Text style={[styles.funnelStepRate, themedStyles.subtext]}>
                    @ {Math.round(goal.answer_rate * 100)}% answer
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textTertiary} style={styles.funnelArrow} />

                <View style={styles.funnelStep}>
                  <View style={[styles.funnelStepDot, { backgroundColor: "#f97316" }]} />
                  <Text style={[styles.funnelStepText, themedStyles.text]}>
                    {metrics.conversationsNeeded} conversations
                  </Text>
                  <Text style={[styles.funnelStepRate, themedStyles.subtext]}>
                    @ {Math.round(goal.schedule_rate * 100)}% schedule
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textTertiary} style={styles.funnelArrow} />

                <View style={styles.funnelStep}>
                  <View style={[styles.funnelStepDot, { backgroundColor: "#22c55e" }]} />
                  <Text style={[styles.funnelStepText, themedStyles.text]}>
                    {metrics.appointmentsNeeded} meetings
                  </Text>
                  <Text style={[styles.funnelStepRate, themedStyles.subtext]}>
                    @ {Math.round(goal.commit_rate * 100)}% commit
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textTertiary} style={styles.funnelArrow} />

                <View style={styles.funnelStep}>
                  <View style={[styles.funnelStepDot, { backgroundColor: "#8b5cf6" }]} />
                  <Text style={[styles.funnelStepText, themedStyles.text]}>
                    {metrics.partnersNeeded} new partners
                  </Text>
                  <Text style={[styles.funnelStepRate, themedStyles.subtext]}>
                    @ {formatCurrency(goal.avg_gift_cents)}/mo avg
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* This Week's Progress */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.text]}>This Week</Text>

            <View style={styles.weeklyTargets}>
              <View style={[styles.weeklyTargetCard, themedStyles.card]}>
                <Target size={24} color="#3b82f6" strokeWidth={2} />
                <View style={styles.weeklyTargetProgress}>
                  <Text style={[styles.weeklyTargetActual, { color: meetingsThisWeek >= metrics.weeklyMeetings ? "#22c55e" : "#3b82f6" }]}>
                    {meetingsThisWeek}
                  </Text>
                  <Text style={[styles.weeklyTargetOf, themedStyles.subtext]}>/</Text>
                  <Text style={[styles.weeklyTargetGoal, themedStyles.subtext]}>
                    {metrics.weeklyMeetings}
                  </Text>
                </View>
                <Text style={[styles.weeklyTargetLabel, themedStyles.subtext]}>
                  Meetings
                </Text>
                <View style={[styles.weeklyProgressBar, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]}>
                  <View
                    style={[
                      styles.weeklyProgressFill,
                      {
                        width: `${Math.min(100, metrics.weeklyMeetings > 0 ? (meetingsThisWeek / metrics.weeklyMeetings) * 100 : 0)}%`,
                        backgroundColor: meetingsThisWeek >= metrics.weeklyMeetings ? "#22c55e" : "#3b82f6",
                      }
                    ]}
                  />
                </View>
              </View>
              <View style={[styles.weeklyTargetCard, themedStyles.card]}>
                <Phone size={24} color="#8b5cf6" strokeWidth={2} />
                <View style={styles.weeklyTargetProgress}>
                  <Text style={[styles.weeklyTargetActual, { color: callsThisWeek >= metrics.weeklyCalls ? "#22c55e" : "#8b5cf6" }]}>
                    {callsThisWeek}
                  </Text>
                  <Text style={[styles.weeklyTargetOf, themedStyles.subtext]}>/</Text>
                  <Text style={[styles.weeklyTargetGoal, themedStyles.subtext]}>
                    {metrics.weeklyCalls}
                  </Text>
                </View>
                <Text style={[styles.weeklyTargetLabel, themedStyles.subtext]}>
                  Calls
                </Text>
                <View style={[styles.weeklyProgressBar, { backgroundColor: isDark ? "#38383a" : "#e2e8f0" }]}>
                  <View
                    style={[
                      styles.weeklyProgressFill,
                      {
                        width: `${Math.min(100, metrics.weeklyCalls > 0 ? (callsThisWeek / metrics.weeklyCalls) * 100 : 0)}%`,
                        backgroundColor: callsThisWeek >= metrics.weeklyCalls ? "#22c55e" : "#8b5cf6",
                      }
                    ]}
                  />
                </View>
              </View>
            </View>
          </View>

          {/* Total Progress */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, themedStyles.text]}>Total Progress</Text>

            <View style={styles.weeklyTargets}>
              <View style={[styles.totalCard, themedStyles.card]}>
                <Text style={[styles.totalLabel, themedStyles.subtext]}>Meetings</Text>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalActual, { color: "#3b82f6" }]}>{totalMeetings}</Text>
                  <Text style={[styles.totalOf, themedStyles.subtext]}>/ {metrics.appointmentsNeeded} needed</Text>
                </View>
              </View>
              <View style={[styles.totalCard, themedStyles.card]}>
                <Text style={[styles.totalLabel, themedStyles.subtext]}>Calls</Text>
                <View style={styles.totalRow}>
                  <Text style={[styles.totalActual, { color: "#8b5cf6" }]}>{totalCalls}</Text>
                  <Text style={[styles.totalOf, themedStyles.subtext]}>/ {metrics.callsNeeded} needed</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Time Remaining */}
          <View style={[styles.timeCard, themedStyles.card]}>
            <TrendingUp size={20} color={colors.tint} strokeWidth={2} />
            <View style={styles.timeCardContent}>
              <Text style={[styles.timeCardValue, themedStyles.text]}>
                {metrics.weeksRemaining} weeks remaining
              </Text>
              <Text style={[styles.timeCardLabel, themedStyles.subtext]}>
                Goal ends {formatDate(metrics.endDate)}
              </Text>
            </View>
          </View>

          <View style={{ height: 40 }} />
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }
);

GoalDetailSheet.displayName = "GoalDetailSheet";

export default GoalDetailSheet;

const styles = StyleSheet.create({
  bottomSheetBackground: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handleIndicator: {
    width: 40,
  },
  contentContainer: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  goalName: {
    fontSize: 22,
    fontWeight: "bold",
    flex: 1,
  },
  weekBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
    marginBottom: 24,
  },
  weekText: {
    fontSize: 14,
    fontWeight: "600",
  },
  weekDates: {
    fontSize: 12,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "600",
    marginBottom: 12,
  },
  progressCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  progressCircleContainer: {
    alignItems: "center",
  },
  progressCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    overflow: "hidden",
    justifyContent: "flex-end",
    position: "relative",
  },
  progressCircleFill: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: 50,
  },
  progressCircleContent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  progressPercent: {
    fontSize: 24,
    fontWeight: "bold",
  },
  progressStats: {
    flex: 1,
    gap: 12,
  },
  progressStat: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressStatLabel: {
    fontSize: 14,
  },
  progressStatValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  funnelCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  funnelSummary: {
    flexDirection: "row",
    marginBottom: 20,
  },
  funnelSummaryItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  funnelSummaryValue: {
    fontSize: 28,
    fontWeight: "bold",
  },
  funnelSummaryLabel: {
    fontSize: 12,
    textAlign: "center",
  },
  funnelDivider: {
    width: 1,
    marginHorizontal: 16,
  },
  funnelSteps: {
    gap: 8,
  },
  funnelStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  funnelStepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  funnelStepText: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  funnelStepRate: {
    fontSize: 12,
  },
  funnelArrow: {
    marginLeft: 20,
    marginVertical: 4,
    transform: [{ rotate: "90deg" }],
  },
  weeklyTargets: {
    flexDirection: "row",
    gap: 12,
  },
  weeklyTargetCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  weeklyTargetValue: {
    fontSize: 32,
    fontWeight: "bold",
  },
  weeklyTargetLabel: {
    fontSize: 13,
    textAlign: "center",
  },
  weeklyTargetProgress: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
  },
  weeklyTargetActual: {
    fontSize: 28,
    fontWeight: "bold",
  },
  weeklyTargetOf: {
    fontSize: 16,
  },
  weeklyTargetGoal: {
    fontSize: 16,
  },
  weeklyProgressBar: {
    height: 6,
    borderRadius: 3,
    width: "100%",
    marginTop: 4,
  },
  weeklyProgressFill: {
    height: "100%",
    borderRadius: 3,
  },
  totalCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 4,
  },
  totalLabel: {
    fontSize: 13,
  },
  totalRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  totalActual: {
    fontSize: 24,
    fontWeight: "bold",
  },
  totalOf: {
    fontSize: 13,
  },
  timeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  timeCardContent: {
    flex: 1,
  },
  timeCardValue: {
    fontSize: 16,
    fontWeight: "600",
  },
  timeCardLabel: {
    fontSize: 13,
    marginTop: 2,
  },
});
