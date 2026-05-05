import React from "react";
import { View, Text, StyleSheet, ScrollView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";

function StatCard({ icon, label, value, color, sub }: {
  icon: string; label: string; value: string | number; color: string; sub?: string;
}) {
  const colors = useColors();
  return (
    <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.statIcon, { backgroundColor: color + "15" }]}>
        <Ionicons name={icon as any} size={22} color={color} />
      </View>
      <Text style={[styles.statValue, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{label}</Text>
      {sub && <Text style={[styles.statSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{sub}</Text>}
    </View>
  );
}

function WeekBar({ day, score, completionRate, isToday }: {
  day: string; score: number | null; completionRate: number | null; isToday?: boolean;
}) {
  const colors = useColors();
  const barHeight = score != null ? Math.max(4, (score / 100) * 100) : 0;
  const dayLabel = new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" });

  return (
    <View style={styles.weekBarWrap}>
      <View style={styles.weekBarTrack}>
        {score != null ? (
          <View style={[styles.weekBarFill, { height: barHeight, backgroundColor: isToday ? colors.accent : colors.primary }]} />
        ) : (
          <View style={[styles.weekBarEmpty, { backgroundColor: colors.muted }]} />
        )}
      </View>
      {score != null && (
        <Text style={[styles.weekBarScore, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{score}</Text>
      )}
      <Text style={[styles.weekBarDay, { color: isToday ? colors.primary : colors.mutedForeground, fontFamily: isToday ? "Inter_600SemiBold" : "Inter_400Regular" }]}>
        {dayLabel}
      </Text>
    </View>
  );
}

function ScoreRing({ score }: { score: number }) {
  const colors = useColors();
  const color = score >= 80 ? colors.success : score >= 60 ? colors.accent : score >= 40 ? colors.warning : colors.destructive;
  const circumference = 2 * Math.PI * 40;
  const strokeDash = (score / 100) * circumference;

  return (
    <View style={styles.ringContainer}>
      <View style={[styles.scoreRingOuter, { borderColor: color + "20" }]}>
        <View style={[styles.scoreRingProgress, {
          borderColor: color,
          borderTopColor: "transparent",
          borderRightColor: score > 50 ? color : "transparent",
          transform: [{ rotate: "-90deg" }],
        }]} />
        <View style={styles.scoreRingCenter}>
          <Text style={[styles.scoreRingValue, { color: color, fontFamily: "Inter_700Bold" }]}>{Math.round(score)}</Text>
          <Text style={[styles.scoreRingLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>avg</Text>
        </View>
      </View>
    </View>
  );
}

export default function InsightsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { accessToken } = useAuth();

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 + 84 : insets.bottom + 84;

  const { data: summary, isLoading: loadSum } = useQuery({
    queryKey: ["analytics-summary"],
    queryFn: () => api.getAnalyticsSummary(accessToken!),
    enabled: !!accessToken,
  });

  const { data: weekly, isLoading: loadWeek } = useQuery({
    queryKey: ["analytics-weekly"],
    queryFn: () => api.getWeeklyAnalytics(accessToken!),
    enabled: !!accessToken,
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 12, paddingBottom: bottomInset }]}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.pageTitle, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>Insights</Text>
      <Text style={[styles.pageSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>Your performance overview</Text>

      {/* Streak hero */}
      <View style={[styles.streakHero, { backgroundColor: colors.accent, shadowColor: colors.accent }]}>
        <View style={styles.streakLeft}>
          <Text style={[styles.streakNum, { color: "#fff", fontFamily: "Inter_700Bold" }]}>{summary?.streakCurrent ?? 0}</Text>
          <Text style={[styles.streakLabel, { color: "rgba(255,255,255,0.85)", fontFamily: "Inter_400Regular" }]}>day streak</Text>
          <Text style={[styles.streakBest, { color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" }]}>Best: {summary?.streakLongest ?? 0} days</Text>
        </View>
        <View style={styles.streakRight}>
          <Ionicons name="flame" size={64} color="rgba(255,255,255,0.3)" />
        </View>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <StatCard
          icon="trophy-outline"
          label="Avg Score"
          value={summary ? `${Math.round(summary.avgScore)}` : "—"}
          color={colors.primary}
          sub="out of 100"
        />
        <StatCard
          icon="checkmark-done-outline"
          label="Completion"
          value={summary ? `${Math.round(summary.completionRate)}%` : "—"}
          color={colors.success}
          sub="task rate"
        />
        <StatCard
          icon="calendar-outline"
          label="Sessions"
          value={summary?.totalSessions ?? 0}
          color={colors.accent}
          sub="total"
        />
      </View>

      {/* Average score ring */}
      {summary && summary.avgScore > 0 && (
        <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>30-Day Average</Text>
          <View style={styles.ringRow}>
            <ScoreRing score={summary.avgScore} />
            <View style={styles.ringLegend}>
              {[
                { range: "90–100", label: "Exceptional", color: colors.success },
                { range: "70–89", label: "Strong effort", color: colors.primary },
                { range: "50–69", label: "Making progress", color: colors.accent },
                { range: "30–49", label: "Room to grow", color: colors.warning },
                { range: "0–29", label: "Keep going", color: colors.destructive },
              ].map((item) => (
                <View key={item.range} style={styles.legendRow}>
                  <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                  <Text style={[styles.legendText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
                    {item.range} — {item.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* Weekly chart */}
      <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>This Week</Text>
        {loadWeek ? (
          <View style={[styles.skeletonBar, { backgroundColor: colors.muted }]} />
        ) : (
          <View style={styles.weekChart}>
            {(weekly?.days ?? []).map((d) => (
              <WeekBar key={d.date} day={d.date} score={d.score} completionRate={d.completionRate} isToday={d.date === today} />
            ))}
          </View>
        )}
      </View>

      {/* Improvements */}
      {!loadSum && !summary?.totalSessions && (
        <View style={[styles.emptyCard, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          <Ionicons name="bar-chart-outline" size={32} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
            Complete your first daily session to see insights here.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  pageTitle: { fontSize: 30, letterSpacing: -0.5 },
  pageSub: { fontSize: 14, marginTop: 4, marginBottom: 20 },
  streakHero: { borderRadius: 22, padding: 22, flexDirection: "row", alignItems: "center", marginBottom: 16, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 8, overflow: "hidden" },
  streakLeft: { flex: 1 },
  streakNum: { fontSize: 56, lineHeight: 60, letterSpacing: -2 },
  streakLabel: { fontSize: 16 },
  streakBest: { fontSize: 13, marginTop: 4 },
  streakRight: { position: "absolute", right: 16 },
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  statCard: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 14, alignItems: "center", gap: 4 },
  statIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  statValue: { fontSize: 22 },
  statLabel: { fontSize: 12, textAlign: "center" },
  statSub: { fontSize: 10, textAlign: "center" },
  sectionCard: { borderRadius: 20, borderWidth: 1, padding: 18, marginBottom: 16, gap: 16 },
  sectionTitle: { fontSize: 17 },
  ringRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  ringContainer: {},
  scoreRingOuter: { width: 90, height: 90, borderRadius: 45, borderWidth: 8, alignItems: "center", justifyContent: "center" },
  scoreRingProgress: { position: "absolute", width: 90, height: 90, borderRadius: 45, borderWidth: 8 },
  scoreRingCenter: { alignItems: "center" },
  scoreRingValue: { fontSize: 20 },
  scoreRingLabel: { fontSize: 11 },
  ringLegend: { flex: 1, gap: 6 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 12 },
  weekChart: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", height: 130, paddingTop: 8 },
  weekBarWrap: { flex: 1, alignItems: "center", gap: 4 },
  weekBarTrack: { flex: 1, width: "70%", justifyContent: "flex-end", borderRadius: 4, overflow: "hidden" },
  weekBarFill: { width: "100%", borderRadius: 4 },
  weekBarEmpty: { width: "100%", height: 6, borderRadius: 3 },
  weekBarScore: { fontSize: 10 },
  weekBarDay: { fontSize: 12 },
  skeletonBar: { height: 120, borderRadius: 12 },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: "center", gap: 12 },
  emptyText: { fontSize: 14, textAlign: "center", lineHeight: 21 },
});
