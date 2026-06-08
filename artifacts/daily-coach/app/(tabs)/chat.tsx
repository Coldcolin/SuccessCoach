import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  FlatList, Platform, ActivityIndicator,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { api, Session } from "@/services/api";
import { AssistantMessageBody } from "@/components/AssistantMessageBody";
import { parseAssistantMessage } from "@/lib/parseAssistantMessage";

interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

type ChatMode = "morning" | "evening";

function Bubble({ msg, isUser }: { msg: Message; isUser: boolean }) {
  const colors = useColors();
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
    opacity.value = withSpring(1);
  }, []);

  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: opacity.value }));

  const parsed = isUser
    ? ({ kind: "plain" as const, text: msg.content })
    : parseAssistantMessage(msg.content);

  return (
    <Animated.View style={[styles.bubbleWrap, isUser ? styles.bubbleRight : styles.bubbleLeft, anim]}>
      {!isUser && (
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Ionicons name="sunny" size={14} color="#fff" />
        </View>
      )}
      <View style={[
        styles.bubble,
        isUser
          ? { backgroundColor: colors.userBubble, borderBottomRightRadius: 4 }
          : { backgroundColor: colors.aiBubble, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
        { maxWidth: "82%" },
      ]}>
        <AssistantMessageBody parsed={parsed} isUser={isUser} />
        <Text style={[styles.bubbleTime, { color: isUser ? "rgba(255,255,255,0.6)" : colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
          {new Date(msg.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
        </Text>
      </View>
    </Animated.View>
  );
}

function TypingIndicator() {
  const colors = useColors();
  return (
    <View style={[styles.bubbleWrap, styles.bubbleLeft]}>
      <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
        <Ionicons name="sunny" size={14} color="#fff" />
      </View>
      <View style={[styles.bubble, styles.typingBubble, { backgroundColor: colors.aiBubble, borderWidth: 1, borderColor: colors.border }]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, accessToken } = useAuth();
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<ChatMode>("morning");
  const [localMessages, setLocalMessages] = useState<Message[]>([]);
  const [showGoalsSaved, setShowGoalsSaved] = useState(false);
  const [showEvaluation, setShowEvaluation] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  const { data } = useQuery({
    queryKey: ["today"],
    queryFn: () => api.getToday(accessToken!),
    enabled: !!accessToken,
  });

  const session = data?.session ?? null;

  useFocusEffect(
    useCallback(() => {
      return () => {
        void qc.invalidateQueries({ queryKey: ["today"] });
      };
    }, [qc])
  );

  // Determine chat mode from session state
  useEffect(() => {
    if (!session) { setMode("morning"); return; }
    const hour = new Date().getHours();
    if (session.status === "evaluated") {
      setMode("evening");
    } else if (session.morningCompletedAt && hour >= 15) {
      setMode("evening");
    } else {
      setMode("morning");
    }
  }, [session]);

  // Load conversation history (stored oldest-first on the server;
  // localMessages is kept newest-first so an inverted FlatList renders
  // the latest message at the bottom).
  useEffect(() => {
    if (!session) { setLocalMessages([]); return; }
    const history = session.conversationHistory ?? [];
    let filtered: Message[];
    if (mode === "evening" && session.morningCompletedAt) {
      const cutoff = new Date(session.morningCompletedAt);
      filtered = history.filter((m) => new Date(m.timestamp) > cutoff);
    } else if (mode === "morning") {
      filtered = history.filter((m) => !session.morningCompletedAt || new Date(m.timestamp) <= new Date(session.morningCompletedAt));
    } else {
      filtered = history;
    }
    setLocalMessages([...filtered].reverse());
  }, [session, mode]);

  const switchMode = (m: ChatMode) => {
    setMode(m);
    setShowGoalsSaved(false);
    setShowEvaluation(false);
  };

  async function send() {
    if (!input.trim() || sending || !accessToken) return;
    const msg = input.trim();
    setInput("");
    setSending(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const userMsg: Message = { role: "user", content: msg, timestamp: new Date().toISOString() };
    setLocalMessages((prev) => [userMsg, ...prev]);

    try {
      if (mode === "morning") {
        const res = await api.sendMorning(accessToken, msg);
        const aiMsg: Message = { role: "assistant", content: res.reply, timestamp: new Date().toISOString() };
        setLocalMessages((prev) => [aiMsg, ...prev]);
        if (res.goalsReady) {
          setShowGoalsSaved(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        qc.setQueryData(["today"], { session: res.session });
      } else {
        const res = await api.sendEvening(accessToken, msg);
        const aiMsg: Message = { role: "assistant", content: res.reply, timestamp: new Date().toISOString() };
        setLocalMessages((prev) => [aiMsg, ...prev]);
        if (res.evaluationReady) {
          setShowEvaluation(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        qc.setQueryData(["today"], { session: res.session });
      }
    } catch (err: any) {
      const errMsg: Message = { role: "assistant", content: "Sorry, something went wrong. Please try again.", timestamp: new Date().toISOString() };
      setLocalMessages((prev) => [errMsg, ...prev]);
    } finally {
      setSending(false);
    }
  }

  const isEvaluated = session?.status === "evaluated";
  const hasMorningGoals = (session?.aiRefinedGoals?.length ?? 0) > 0;

  const renderItem = useCallback(({ item }: { item: Message }) => (
    <Bubble msg={item} isUser={item.role === "user"} />
  ), []);

  const listHeader = useCallback(() => {
    if (sending) return <TypingIndicator />;
    return null;
  }, [sending]);

  const getWelcomeMessage = (): Message => {
    if (mode === "evening" && session) {
      const completed = session.aiRefinedGoals.filter((g) => g.completed).length;
      const total = session.aiRefinedGoals.length;
      return {
        role: "assistant",
        content: `Welcome to your evening reflection! You completed ${completed} of ${total} goals today. How did it go? What wins are you proud of?`,
        timestamp: new Date().toISOString(),
      };
    }
    return {
      role: "assistant",
      content: `Good ${new Date().getHours() < 12 ? "morning" : "day"}! I'm your success coach. What does success look like for you today? Describe your ideal outcome and I'll help you refine it into clear, achievable goals.`,
      timestamp: new Date().toISOString(),
    };
  };

  const displayMessages = localMessages.length > 0 ? localMessages : [getWelcomeMessage()];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topInset + 8, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <View style={[styles.coachAvatar, { backgroundColor: colors.primary }]}>
          <Ionicons name="sunny" size={22} color="#fff" />
        </View>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>Success Coach</Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>AI-powered coaching</Text>
        </View>

        {/* Mode toggle */}
        <View style={[styles.modeToggle, { backgroundColor: colors.muted }]}>
          {(["morning", "evening"] as ChatMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.modeBtn, mode === m && { backgroundColor: colors.card, shadowColor: "#000" }]}
              onPress={() => switchMode(m)}
            >
              <Ionicons name={m === "morning" ? "sunny-outline" : "moon-outline"} size={16} color={mode === m ? colors.primary : colors.mutedForeground} />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
        <FlatList
          data={displayMessages}
          renderItem={renderItem}
          keyExtractor={(_, i) => i.toString()}
          inverted
          contentContainerStyle={[styles.list, { paddingBottom: 8, paddingTop: 8 }]}
          ListHeaderComponent={listHeader}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />

        {/* Goals saved banner */}
        {showGoalsSaved && (
          <View style={[styles.banner, { backgroundColor: colors.success + "15", borderColor: colors.success + "30" }]}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <Text style={[styles.bannerText, { color: colors.success, fontFamily: "Inter_500Medium" }]}>Goals saved! Head to Today to track them.</Text>
            <TouchableOpacity onPress={() => setShowGoalsSaved(false)}>
              <Ionicons name="close" size={18} color={colors.success} />
            </TouchableOpacity>
          </View>
        )}

        {/* Eval banner */}
        {showEvaluation && session?.evaluation && (
          <View style={[styles.evalBanner, { backgroundColor: colors.primary + "12", borderColor: colors.primary + "25" }]}>
            <View style={styles.evalBannerHeader}>
              <Ionicons name="trophy-outline" size={20} color={colors.primary} />
              <Text style={[styles.evalBannerTitle, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>Day Score: {session.evaluation.score}/100</Text>
            </View>
            <Text style={[styles.evalBannerFeedback, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}>{session.evaluation.feedback}</Text>
          </View>
        )}

        {/* Input */}
        {!isEvaluated ? (
          <View style={[styles.inputContainer, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: bottomInset + 84 }]}>
            <View style={[styles.inputRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TextInput
                ref={inputRef}
                style={[styles.textInput, { color: colors.foreground, fontFamily: "Inter_400Regular" }]}
                placeholder={mode === "morning" ? "Describe your goals for today..." : "Reflect on your day..."}
                placeholderTextColor={colors.mutedForeground}
                value={input}
                onChangeText={setInput}
                multiline
                maxLength={2000}
                returnKeyType="default"
                onSubmitEditing={send}
              />
              <TouchableOpacity
                style={[styles.sendBtn, { backgroundColor: input.trim() && !sending ? colors.primary : colors.muted }]}
                onPress={send}
                disabled={!input.trim() || sending}
                activeOpacity={0.8}
              >
                <Ionicons name="send" size={18} color={input.trim() && !sending ? "#fff" : colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[styles.doneWrap, { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: bottomInset + 84 }]}>
            <Text style={[styles.doneText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>Day complete! See you tomorrow.</Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, gap: 12 },
  coachAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  headerInfo: { flex: 1 },
  headerTitle: { fontSize: 16 },
  headerSub: { fontSize: 12 },
  modeToggle: { flexDirection: "row", borderRadius: 10, padding: 3, gap: 2 },
  modeBtn: { padding: 8, borderRadius: 8 },
  list: { paddingHorizontal: 16 },
  bubbleWrap: { flexDirection: "row", alignItems: "flex-end", marginVertical: 4, gap: 8 },
  bubbleLeft: { alignSelf: "flex-start" },
  bubbleRight: { alignSelf: "flex-end", flexDirection: "row-reverse" },
  avatar: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  bubble: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, gap: 4 },
  typingBubble: { paddingHorizontal: 16, paddingVertical: 12 },
  bubbleTime: { fontSize: 11 },
  banner: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  bannerText: { flex: 1, fontSize: 14 },
  evalBanner: { marginHorizontal: 16, marginBottom: 8, padding: 14, borderRadius: 14, borderWidth: 1, gap: 8 },
  evalBannerHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  evalBannerTitle: { fontSize: 16 },
  evalBannerFeedback: { fontSize: 14, lineHeight: 21 },
  inputContainer: { borderTopWidth: 1, paddingHorizontal: 12, paddingTop: 10 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", borderRadius: 24, borderWidth: 1, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, gap: 8 },
  textInput: { flex: 1, fontSize: 16, maxHeight: 120, paddingVertical: 6 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  doneWrap: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 16, alignItems: "center" },
  doneText: { fontSize: 15 },
});
