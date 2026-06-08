import React from "react";
import { View, Text, StyleSheet, Platform, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import type {
  ParsedAssistantMessage,
  EvaluationReadyPayload,
  GoalsReadyPayload,
} from "@/lib/parseAssistantMessage";

type Colors = ReturnType<typeof useColors>;

function IntroText({ intro, colors }: { intro: string; colors: Colors }) {
  return (
    <Text style={[styles.bubbleText, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
      {intro}
    </Text>
  );
}

function EvaluationReportBlock({ payload, colors }: { payload: EvaluationReadyPayload; colors: Colors }) {
  return (
    <View style={[styles.reportCard, { borderColor: colors.border, backgroundColor: colors.muted + "40" }]}>
      <Text style={[styles.reportTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
        Day report
      </Text>
      <View style={styles.evalScoreRow}>
        <Ionicons name="trophy-outline" size={18} color={colors.primary} />
        <Text style={[styles.evalScoreText, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>
          Score: {payload.score}/100
        </Text>
      </View>
      {!!payload.feedback && (
        <Text style={[styles.reportBody, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
          {payload.feedback}
        </Text>
      )}
      {!!payload.encouragement && (
        <Text style={[styles.reportEmphasis, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>
          {payload.encouragement}
        </Text>
      )}
      {payload.improvements.length > 0 && (
        <View style={styles.bulletList}>
          <Text style={[styles.bulletLabel, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
            Next steps
          </Text>
          {payload.improvements.map((line, idx) => (
            <View key={`${idx}-${line.slice(0, 24)}`} style={styles.bulletRow}>
              <Text style={[styles.bullet, { color: colors.primary }]}>{"\u2022"}</Text>
              <Text style={[styles.bulletText, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
                {line}
              </Text>
            </View>
          ))}
        </View>
      )}
      {!!payload.reply && (
        <Text style={[styles.reportFooter, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
          {payload.reply}
        </Text>
      )}
    </View>
  );
}

function priorityColor(priority: GoalsReadyPayload["goals"][0]["priority"], colors: Colors): string {
  if (priority === "high") return colors.priorityHigh;
  if (priority === "medium") return colors.priorityMedium;
  return colors.priorityLow;
}

function GoalsReportBlock({ payload, colors }: { payload: GoalsReadyPayload; colors: Colors }) {
  return (
    <View style={[styles.reportCard, { borderColor: colors.border, backgroundColor: colors.muted + "40" }]}>
      <Text style={[styles.reportTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>
        Goals captured
      </Text>
      {!!payload.summary && (
        <Text style={[styles.reportBody, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
          {payload.summary}
        </Text>
      )}
      {!!payload.estimatedDuration && (
        <Text style={[styles.metaLine, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          Estimated: {payload.estimatedDuration}
        </Text>
      )}
      <View style={styles.goalsList}>
        {payload.goals.map((goal, idx) => (
          <View key={`${idx}-${goal.text.slice(0, 24)}`} style={styles.goalRow}>
            <View style={[styles.priorityDot, { backgroundColor: priorityColor(goal.priority, colors) }]} />
            <Text style={[styles.goalText, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
              {goal.text}
            </Text>
          </View>
        ))}
      </View>
      {!!payload.reply && (
        <Text style={[styles.reportFooter, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
          {payload.reply}
        </Text>
      )}
    </View>
  );
}

function JsonPreviewBlock({ value, colors }: { value: unknown; colors: Colors }) {
  const formatted = JSON.stringify(value, null, 2);
  const monoFont = Platform.OS === "ios" ? "Menlo" : "monospace";
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      style={[styles.jsonScroll, { borderColor: colors.border, backgroundColor: colors.muted + "40" }]}
    >
      <Text
        style={[styles.jsonText, { color: colors.aiBubbleForeground, fontFamily: monoFont }]}
        selectable
      >
        {formatted}
      </Text>
    </ScrollView>
  );
}

export function AssistantMessageBody({
  parsed,
  isUser,
}: {
  parsed: ParsedAssistantMessage;
  isUser: boolean;
}) {
  const colors = useColors();
  const textColor = isUser ? colors.userBubbleForeground : colors.aiBubbleForeground;

  switch (parsed.kind) {
    case "plain":
      return (
        <Text style={[styles.bubbleText, { color: textColor, fontFamily: "Inter_400Regular" }]}>
          {parsed.text}
        </Text>
      );
    case "conversation":
      return (
        <>
          {!!parsed.intro && <IntroText intro={parsed.intro} colors={colors} />}
          <Text style={[styles.bubbleText, { color: colors.aiBubbleForeground, fontFamily: "Inter_400Regular" }]}>
            {parsed.reply}
          </Text>
        </>
      );
    case "goals_ready":
      return (
        <>
          {!!parsed.intro && <IntroText intro={parsed.intro} colors={colors} />}
          <GoalsReportBlock payload={parsed.payload} colors={colors} />
        </>
      );
    case "evaluation_ready":
      return (
        <>
          {!!parsed.intro && <IntroText intro={parsed.intro} colors={colors} />}
          <EvaluationReportBlock payload={parsed.payload} colors={colors} />
        </>
      );
    case "json":
      return (
        <>
          {!!parsed.intro && <IntroText intro={parsed.intro} colors={colors} />}
          <JsonPreviewBlock value={parsed.value} colors={colors} />
        </>
      );
  }
}

const styles = StyleSheet.create({
  bubbleText: { fontSize: 15, lineHeight: 22 },
  reportCard: { marginTop: 8, padding: 12, borderRadius: 14, borderWidth: 1, gap: 8 },
  reportTitle: { fontSize: 14 },
  reportBody: { fontSize: 14, lineHeight: 21 },
  reportEmphasis: { fontSize: 14, lineHeight: 20 },
  reportFooter: { fontSize: 14, lineHeight: 21, marginTop: 4 },
  metaLine: { fontSize: 13 },
  evalScoreRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  evalScoreText: { fontSize: 15 },
  bulletList: { gap: 6 },
  bulletLabel: { fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingRight: 4 },
  bullet: { fontSize: 15, lineHeight: 21, marginTop: 1, width: 12 },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 21 },
  goalsList: { gap: 8 },
  goalRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  priorityDot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  goalText: { flex: 1, fontSize: 14, lineHeight: 21 },
  jsonScroll: { marginTop: 8, maxHeight: 220, borderRadius: 12, borderWidth: 1, padding: 10 },
  jsonText: { fontSize: 12, lineHeight: 18 },
});
