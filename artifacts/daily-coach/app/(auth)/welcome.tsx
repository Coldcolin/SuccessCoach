import React, { useRef, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Platform } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  withSequence,
  Easing,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

const { width, height } = Dimensions.get("window");

function AnimatedOrb({ delay, size, x, y, color }: { delay: number; size: number; x: number; y: number; color: string }) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    opacity.value = withDelay(delay, withRepeat(withSequence(
      withTiming(0.4, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
      withTiming(0.15, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
    ), -1, true));
    scale.value = withDelay(delay, withRepeat(withSequence(
      withTiming(1.1, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
      withTiming(0.9, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
    ), -1, true));
  }, []);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color, left: x, top: y }, animStyle]} />
  );
}

export default function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const headerOpacity = useSharedValue(0);
  const headerY = useSharedValue(30);
  const subOpacity = useSharedValue(0);
  const btnOpacity = useSharedValue(0);

  useEffect(() => {
    headerOpacity.value = withDelay(400, withTiming(1, { duration: 800 }));
    headerY.value = withDelay(400, withTiming(0, { duration: 800, easing: Easing.out(Easing.quad) }));
    subOpacity.value = withDelay(800, withTiming(1, { duration: 700 }));
    btnOpacity.value = withDelay(1200, withTiming(1, { duration: 700 }));
  }, []);

  const headerStyle = useAnimatedStyle(() => ({ opacity: headerOpacity.value, transform: [{ translateY: headerY.value }] }));
  const subStyle = useAnimatedStyle(() => ({ opacity: subOpacity.value }));
  const btnStyle = useAnimatedStyle(() => ({ opacity: btnOpacity.value }));

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AnimatedOrb delay={0} size={300} x={-80} y={-60} color={colors.primary} />
      <AnimatedOrb delay={500} size={200} x={width - 100} y={height * 0.3} color={colors.accent} />
      <AnimatedOrb delay={1000} size={150} x={width * 0.3} y={height * 0.65} color={colors.primary} />

      <View style={[styles.content, { paddingTop: topInset + 60, paddingBottom: bottomInset + 24 }]}>
        <View style={styles.top}>
          <Animated.View style={[styles.iconWrap, headerStyle, { backgroundColor: colors.primary + "20", borderColor: colors.primary + "40" }]}>
            <Ionicons name="sunny" size={44} color={colors.primary} />
          </Animated.View>

          <Animated.View style={headerStyle}>
            <Text style={[styles.headline, { color: colors.foreground, fontFamily: "Inter_700Bold" }]}>
              Daily Success{"\n"}Coach
            </Text>
            <Text style={[styles.tagline, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>
              Start each day with intention.{"\n"}End it with clarity.
            </Text>
          </Animated.View>

          <Animated.View style={[styles.features, subStyle]}>
            {[
              { icon: "chatbubble-ellipses-outline", text: "AI-powered morning coaching" },
              { icon: "checkmark-circle-outline", text: "Smart goal refinement" },
              { icon: "moon-outline", text: "Evening reflection & scoring" },
              { icon: "trending-up-outline", text: "Streak & performance insights" },
            ].map((f, i) => (
              <View key={i} style={styles.featureRow}>
                <View style={[styles.featureIconWrap, { backgroundColor: colors.primary + "15" }]}>
                  <Ionicons name={f.icon as any} size={18} color={colors.primary} />
                </View>
                <Text style={[styles.featureText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{f.text}</Text>
              </View>
            ))}
          </Animated.View>
        </View>

        <Animated.View style={[styles.buttons, btnStyle]}>
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push("/(auth)/register")}
            activeOpacity={0.85}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground, fontFamily: "Inter_600SemiBold" }]}>Get Started</Text>
            <Ionicons name="arrow-forward" size={20} color={colors.primaryForeground} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: colors.border }]}
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.75}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>Sign In</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: "hidden" },
  content: { flex: 1, paddingHorizontal: 28, justifyContent: "space-between" },
  top: { flex: 1, justifyContent: "center", gap: 32 },
  iconWrap: { width: 80, height: 80, borderRadius: 24, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  headline: { fontSize: 42, lineHeight: 50, letterSpacing: -1 },
  tagline: { fontSize: 16, lineHeight: 24, marginTop: 12 },
  features: { gap: 14 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  featureIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  featureText: { fontSize: 15 },
  buttons: { gap: 12 },
  primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16, borderRadius: 16 },
  primaryBtnText: { fontSize: 17 },
  secondaryBtn: { alignItems: "center", justifyContent: "center", paddingVertical: 16, borderRadius: 16, borderWidth: 1 },
  secondaryBtnText: { fontSize: 17 },
});
