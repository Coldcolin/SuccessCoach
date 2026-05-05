import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert, Platform, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQueryClient } from "@tanstack/react-query";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";

function SettingRow({ icon, label, children, noBorder }: {
  icon: string; label: string; children?: React.ReactNode; noBorder?: boolean;
}) {
  const colors = useColors();
  return (
    <View style={[styles.settingRow, !noBorder && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <View style={[styles.settingIcon, { backgroundColor: colors.primary + "12" }]}>
        <Ionicons name={icon as any} size={18} color={colors.primary} />
      </View>
      <Text style={[styles.settingLabel, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}>{label}</Text>
      <View style={styles.settingRight}>{children}</View>
    </View>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, logout, accessToken, updateUser } = useAuth();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameVal, setNameVal] = useState(user?.name ?? "");

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 + 84 : insets.bottom + 84;

  async function updateSetting(updates: Partial<{ morningReminderTime: string; eveningReminderTime: string; notificationsEnabled: boolean; name: string }>) {
    if (!accessToken) return;
    setSaving(true);
    try {
      const updated = await api.updateSettings(accessToken, updates);
      updateUser(updated);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setSaving(false);
  }

  async function saveName() {
    setEditingName(false);
    if (nameVal.trim() !== (user?.name ?? "")) {
      await updateSetting({ name: nameVal.trim() });
    }
  }

  async function handleLogout() {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await logout();
          qc.clear();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  }

  const displayName = user?.name || user?.email?.split("@")[0] || "User";
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 12, paddingBottom: bottomInset }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Avatar & name */}
      <View style={styles.profileHeader}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={[styles.initials, { color: "#fff", fontFamily: "Inter_700Bold" }]}>{initials}</Text>
        </View>
        <View style={styles.profileInfo}>
          {editingName ? (
            <View style={[styles.nameInput, { borderColor: colors.primary, backgroundColor: colors.card }]}>
              <TextInput
                style={[styles.nameInputText, { color: colors.foreground, fontFamily: "Inter_500Medium" }]}
                value={nameVal}
                onChangeText={setNameVal}
                autoFocus
                onBlur={saveName}
                onSubmitEditing={saveName}
              />
            </View>
          ) : (
            <TouchableOpacity onPress={() => setEditingName(true)} style={styles.nameRow}>
              <Text style={[styles.profileName, { color: colors.foreground, fontFamily: "Inter_600SemiBold" }]}>{displayName}</Text>
              <Ionicons name="pencil-outline" size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
          <Text style={[styles.profileEmail, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>{user?.email}</Text>
        </View>
      </View>

      {/* Streak summary */}
      <View style={[styles.streakCard, { backgroundColor: colors.primary }]}>
        <View style={styles.streakItem}>
          <Ionicons name="flame" size={24} color="rgba(255,255,255,0.9)" />
          <Text style={[styles.streakVal, { color: "#fff", fontFamily: "Inter_700Bold" }]}>{user?.streakCurrent ?? 0}</Text>
          <Text style={[styles.streakLab, { color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" }]}>current</Text>
        </View>
        <View style={[styles.streakDivider, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
        <View style={styles.streakItem}>
          <Ionicons name="medal-outline" size={24} color="rgba(255,255,255,0.9)" />
          <Text style={[styles.streakVal, { color: "#fff", fontFamily: "Inter_700Bold" }]}>{user?.streakLongest ?? 0}</Text>
          <Text style={[styles.streakLab, { color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" }]}>best</Text>
        </View>
        <View style={[styles.streakDivider, { backgroundColor: "rgba(255,255,255,0.2)" }]} />
        <View style={styles.streakItem}>
          <Ionicons name="calendar-outline" size={24} color="rgba(255,255,255,0.9)" />
          <Text style={[styles.streakVal, { color: "#fff", fontFamily: "Inter_700Bold" }]}>
            {user?.lastActive ? new Date(user.lastActive + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}
          </Text>
          <Text style={[styles.streakLab, { color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" }]}>last active</Text>
        </View>
      </View>

      {/* Notifications */}
      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionHeader, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>NOTIFICATIONS</Text>
        <SettingRow icon="notifications-outline" label="Enable reminders">
          <Switch
            value={user?.notificationsEnabled ?? true}
            onValueChange={(v) => updateSetting({ notificationsEnabled: v })}
            trackColor={{ false: colors.muted, true: colors.primary + "60" }}
            thumbColor={user?.notificationsEnabled ? colors.primary : colors.mutedForeground}
          />
        </SettingRow>
        <SettingRow icon="sunny-outline" label="Morning reminder" noBorder>
          <Text style={[styles.timeVal, { color: colors.primary, fontFamily: "Inter_600SemiBold" }]}>{user?.morningReminderTime ?? "07:00"}</Text>
        </SettingRow>
      </View>

      {/* About */}
      <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.sectionHeader, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>ABOUT</Text>
        <SettingRow icon="information-circle-outline" label="Version" noBorder>
          <Text style={[styles.versionText, { color: colors.mutedForeground, fontFamily: "Inter_400Regular" }]}>1.0.0</Text>
        </SettingRow>
      </View>

      {/* Sign out */}
      <TouchableOpacity
        style={[styles.signOutBtn, { borderColor: colors.destructive + "40", backgroundColor: colors.destructive + "08" }]}
        onPress={handleLogout}
        activeOpacity={0.8}
      >
        <Ionicons name="log-out-outline" size={20} color={colors.destructive} />
        <Text style={[styles.signOutText, { color: colors.destructive, fontFamily: "Inter_600SemiBold" }]}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20 },
  profileHeader: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 24 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 24 },
  profileInfo: { flex: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  profileName: { fontSize: 22 },
  profileEmail: { fontSize: 14, marginTop: 4 },
  nameInput: { borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 8 },
  nameInputText: { fontSize: 18 },
  streakCard: { borderRadius: 22, padding: 20, flexDirection: "row", alignItems: "center", marginBottom: 20 },
  streakItem: { flex: 1, alignItems: "center", gap: 4 },
  streakDivider: { width: 1, height: 40, marginHorizontal: 8 },
  streakVal: { fontSize: 22 },
  streakLab: { fontSize: 12 },
  section: { borderRadius: 18, borderWidth: 1, marginBottom: 16, overflow: "hidden" },
  sectionHeader: { fontSize: 12, letterSpacing: 0.5, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
  settingRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  settingIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  settingLabel: { flex: 1, fontSize: 15 },
  settingRight: {},
  timeVal: { fontSize: 16 },
  versionText: { fontSize: 15 },
  signOutBtn: { borderRadius: 16, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 15 },
  signOutText: { fontSize: 16 },
});
