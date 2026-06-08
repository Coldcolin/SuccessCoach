import React, { useState, useCallback, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Platform, Animated as RNAnimated,
} from "react-native";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { api, Session } from "@/services/api";

function ProgressRing({ completed, total, color }: { completed: number; total: number; color: string }) {
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  const colors = useColors();
  return (
    <View style={styles.ringWrap}>
      <View style={[styles.ringOuter, { borderColor: color + "20" }]}>
        <View style={[styles.ringInner, { borderColor: color, borderTopColor: "transparent", transform: [{ rotate: `${(pct / 100) * 360}deg` }] }]} />
        <View style={styles.ringCenter}>
          <Text style={[styles.ringPct, { color: color, fontFamily: "Inter_700Bold" }]}>{pct}%</Text>
          <Text style={[styles.ringLabel, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>done</Text>
        </View>
      </View>
    </View>
  );
}

function GoalItem({ goal, onToggle }: {
  goal: { id: string; text: string; priority: "high" | "medium" | "low"; completed: boolean };
  onToggle: (id: string, completed: boolean) => void;
}) {
  const colors = useColors();
  const priorityColor = goal.priority === "high" ? colors.priorityHigh : goal.priority === "medium" ? colors.priorityMedium : colors.priorityLow;
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  function handleToggle() {
    scale.value = withSpring(0.92, {}, () => { scale.value = withSpring(1); });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onToggle(goal.id, !goal.completed);
  }

  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity
        style={[styles.goalItem, { backgroundColor: colors.card, borderColor: colors.border }]}
        onPress={handleToggle}
        activeOpacity={0.8}
      >
        <View style={[styles.priorityDot, { backgroundColor: priorityColor }]} />
        <Text style={[
          styles.goalText,
          { color: goal.completed ? colors.mutedForeground : colors.foreground, fontFamily: "Inter_400Regular" },
          goal.completed && styles.goalDone,
        ]} numberOfLines={2}>{goal.text}</Text>
        <View style={[styles.checkbox, { borderColor: goal.completed ? colors.primary : colors.border, backgroundColor: goal.completed ? colors.primary : "transparent" }]}>
          {goal.completed && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

function TaskItem({ task, onToggle }: {
  task: { id: string; text: string; completed: boolean };
  onToggle: (id: string, completed: boolean) => void;
}) {
  const colors = useColors();
  return (
    <TouchableOpacity
      style={[styles.goalItem, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggle(task.id, !task.completed); }}
      activeOpacity={0.8}
    >
      <View style={[styles.priorityDot, { backgroundColor: colors.mutedForeground }]} />
      <Text style={[styles.goalText, { color: task.completed ? colors.mutedForeground : colors.foreground, fontFamily: "Inter_400Regular" }, task.completed && styles.goalDone]} numberOfLines={2}>
        {task.text}
      </Text>
      <View style={[styles.checkbox, { borderColor: task.completed ? colors.primary : colors.border, backgroundColor: task.completed ? colors.primary : "transparent" }]}>
        {task.completed && <Ionicons name="checkmark" size={14} color="#fff" />}
      </View>
    </TouchableOpacity>
  );
}

export default function TodayScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, accessToken, isLoading: authLoading } = useAuth();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 + 84 : insets.bottom + 84;

  const { data, isLoading } = useQuery({
    queryKey: ["today"],
    queryFn: () => api.getToday(accessToken!),
    enabled: !!accessToken,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (authLoading) return;
    if (!user || !accessToken) {
      router.replace("/(auth)/login");
    }
  }, [user, accessToken, authLoading, router]);

  const session = data?.session ?? null;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: ["today"] });
    setRefreshing(false);
  }, [qc]);

  async function toggleGoal(id: string, completed: boolean) {
    if (!accessToken) return;
    try {
      const updated = await api.toggleTask(accessToken, id, completed, "goal");
      qc.setQueryData(["today"], { session: updated });
    } catch {}
  }

  async function toggleTask(id: string, completed: boolean) {
    if (!accessToken) return;
    try {
      const updated = await api.toggleTask(accessToken, id, completed, "custom");
      qc.setQueryData(["today"], { session: updated });
    } catch {}
  }

  const goals = session?.aiRefinedGoals ?? [];
  const tasks = session?.customTasks ?? [];
  const completedCount = goals.filter((g) => g.completed).length + tasks.filter((t) => t.completed).length;
  const totalCount = goals.length + tasks.length;

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  const name = user?.name?.split(" ")[0] ?? user?.email?.split("@")[0] ?? "there";

  if (authLoading || !user || !accessToken) {
    return null;
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topInset + 12, paddingBottom: bottomInset }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.greeting, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{greeting()},</Text>
            <Text style={[styles.name, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>{name}</Text>
          </View>
          <View style={styles.streakBadge}>
            <View style={[styles.streakInner, { backgroundColor: colors.accent + "20", borderColor: colors.accent + "40" }]}>
              <Ionicons name="flame" size={18} color={colors.accent} />
              <Text style={[styles.streakCount, { color: colors.accent, fontFamily: "Inter_700Bold" }]}>{user?.streakCurrent ?? 0}</Text>
            </View>
          </View>
        </View>

        {/* Date */}
        <Text style={[styles.dateText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </Text>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <View style={[styles.skeleton, { backgroundColor: colors.muted, height: 120, borderRadius: 20 }]} />
            <View style={[styles.skeleton, { backgroundColor: colors.muted, height: 80, borderRadius: 16 }]} />
            <View style={[styles.skeleton, { backgroundColor: colors.muted, height: 80, borderRadius: 16 }]} />
          </View>
        ) : !session ? (
          /* Empty state — no session yet */
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primary + "15" }]}>
              <Ionicons name="sunny-outline" size={36} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Start your day</Text>
            <Text style={[styles.emptyDesc, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Tell your coach what success looks like for you today and get AI-refined goals.
            </Text>
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push("/(tabs)/chat")}
              activeOpacity={0.85}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color="#fff" />
              <Text style={[styles.emptyBtnText, { fontFamily: "Inter_600SemiBold" }]}>Morning Check-in</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Progress card */}
            {totalCount > 0 && (
              <View style={[styles.progressCard, { backgroundColor: colors.primary, shadowColor: colors.primary }]}>
                <View style={styles.progressLeft}>
                  <Text style={[styles.progressTitle, { color: "#fff", fontFamily: "Inter_600SemiBold" }]}>Today's Progress</Text>
                  <Text style={[styles.progressSub, { color: "rgba(255,255,255,0.75)", fontFamily: "Inter_400Regular" }]}>
                    {completedCount} of {totalCount} completed
                  </Text>
                  <View style={[styles.progressBar, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
                    <View style={[styles.progressFill, { width: `${totalCount === 0 ? 0 : (completedCount / totalCount) * 100}%`, backgroundColor: "#fff" }]} />
                  </View>
                </View>
                <ProgressRing completed={completedCount} total={totalCount} color="#fff" />
              </View>
            )}

            {/* Evening CTA */}
            {session.status !== "evaluated" && new Date().getHours() >= 18 && goals.length > 0 && (
              <TouchableOpacity
                style={[styles.eveningBanner, { backgroundColor: colors.accent + "15", borderColor: colors.accent + "30" }]}
                onPress={() => router.push("/(tabs)/chat")}
                activeOpacity={0.8}
              >
                <Ionicons name="moon-outline" size={20} color={colors.accent} />
                <Text style={[styles.eveningText, { color: colors.accent, fontFamily: "Inter_500Medium" }]}>Time for your evening reflection</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.accent} />
              </TouchableOpacity>
            )}

            {/* Evaluation card */}
            {session.evaluation && (
              <View style={[styles.evalCard, { backgroundColor: colors.success + "12", borderColor: colors.success + "30" }]}>
                <View style={styles.evalHeader}>
                  <Ionicons name="trophy-outline" size={22} color={colors.success} />
                  <Text style={[styles.evalTitle, { color: colors.success, fontFamily: "Inter_600SemiBold" }]}>Day Complete</Text>
                  <View style={[styles.scoreBadge, { backgroundColor: colors.success }]}>
                    <Text style={[styles.scoreText, { fontFamily: "Inter_700Bold" }]}>{session.evaluation.score}</Text>
                  </View>
                </View>
                <Text style={[styles.evalFeedback, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>{session.evaluation.feedback}</Text>
                <Text style={[styles.evalEncourage, { color: colors.success, fontFamily: "Inter_500Medium" }]}>{session.evaluation.encouragement}</Text>
              </View>
            )}

            {/* Goals */}
            {goals.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>AI Goals</Text>
                {goals.map((g) => <GoalItem key={g.id} goal={g} onToggle={toggleGoal} />)}
              </View>
            )}

            {/* Custom tasks */}
            {tasks.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Tasks</Text>
                {tasks.map((t) => <TaskItem key={t.id} task={t} onToggle={toggleTask} />)}
              </View>
            )}

            {/* No goals yet — prompt to finish morning coaching */}
            {goals.length === 0
              && session.status === "in_progress"
              && !session.morningCompletedAt
              && tasks.length === 0 && (
              <TouchableOpacity
                style={[styles.continueChat, { backgroundColor: colors.primary + "10", borderColor: colors.primary + "30" }]}
                onPress={() => router.push("/(tabs)/chat")}
                activeOpacity={0.8}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.primary} />
                <Text style={[styles.continueChatText, { color: colors.primary, fontFamily: "Inter_500Medium" }]}>Continue morning coaching →</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      {/* FAB */}
      {session && session.status !== "evaluated" && (
        <TouchableOpacity
          style={[styles.fab, { backgroundColor: colors.primary, bottom: bottomInset, shadowColor: colors.primary }]}
          onPress={async () => {
            if (!accessToken) return;
            const text = await new Promise<string | null>((resolve) => {
              const { Alert } = require("react-native");
              Alert.prompt("Add Task", "What do you want to accomplish?", [
                { text: "Cancel", onPress: () => resolve(null), style: "cancel" },
                { text: "Add", onPress: (t?: string) => resolve(t ?? null) },
              ], "plain-text");
            });
            if (!text?.trim()) return;
            try {
              const updated = await api.addTask(accessToken, text.trim());
              qc.setQueryData(["today"], { session: updated });
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            } catch {}
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={28} color="#fff" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  greeting: { fontSize: 14 },
  name: { fontSize: 28, letterSpacing: -0.5 },
  streakBadge: {},
  streakInner: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  streakCount: { fontSize: 16 },
  dateText: { fontSize: 13, marginTop: 4, marginBottom: 20 },
  loadingWrap: { gap: 12 },
  skeleton: {},
  emptyCard: { borderRadius: 24, borderWidth: 1, padding: 28, alignItems: "center", gap: 12, marginTop: 20 },
  emptyIcon: { width: 72, height: 72, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 20 },
  emptyDesc: { fontSize: 15, textAlign: "center", lineHeight: 22 },
  emptyBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 14, marginTop: 8 },
  emptyBtnText: { fontSize: 16, color: "#fff" },
  progressCard: { borderRadius: 22, padding: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 8 },
  progressLeft: { flex: 1 },
  progressTitle: { fontSize: 17 },
  progressSub: { fontSize: 13, marginTop: 4, marginBottom: 16 },
  progressBar: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  ringWrap: {},
  ringOuter: { width: 68, height: 68, borderRadius: 34, borderWidth: 6, alignItems: "center", justifyContent: "center" },
  ringInner: { position: "absolute", width: 68, height: 68, borderRadius: 34, borderWidth: 6 },
  ringCenter: { alignItems: "center" },
  ringPct: { fontSize: 14 },
  ringLabel: { fontSize: 9 },
  eveningBanner: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 16 },
  eveningText: { flex: 1, fontSize: 14 },
  evalCard: { borderRadius: 20, borderWidth: 1, padding: 20, marginBottom: 16, gap: 10 },
  evalHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  evalTitle: { flex: 1, fontSize: 16 },
  scoreBadge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  scoreText: { color: "#fff", fontSize: 16 },
  evalFeedback: { fontSize: 14, lineHeight: 22 },
  evalEncourage: { fontSize: 14 },
  section: { gap: 10, marginBottom: 20 },
  sectionTitle: { fontSize: 17, marginBottom: 2 },
  goalItem: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1 },
  priorityDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  goalText: { flex: 1, fontSize: 15, lineHeight: 21 },
  goalDone: { textDecorationLine: "line-through" },
  checkbox: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  continueChat: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 14, borderWidth: 1 },
  continueChatText: { fontSize: 15 },
  fab: { position: "absolute", right: 20, width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 },
});
