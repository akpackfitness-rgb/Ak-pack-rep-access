import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  Modal,
  Animated,
  ActivityIndicator,
  ScrollView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "";

type Member = {
  membershipId: string;
  name: string;
  phone: string;
  email: string;
  package: string;
  startDate: string;
  expiryDate: string;
  status: "active" | "expired" | "expiring_soon";
  daysUntilExpiry: number;
  photoUrl?: string;
};

type AttendanceLog = {
  id: string;
  membershipId: string;
  memberName: string;
  package: string;
  type: "entry" | "exit";
  timestamp: string;
  status: "active" | "expired" | "expiring_soon";
  daysUntilExpiry: number;
};

export default function CheckInScreen() {
  const insets = useSafeAreaInsets();
  const [membershipId, setMembershipId] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkType, setCheckType] = useState<"entry" | "exit">("entry");
  const [showPopup, setShowPopup] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [log, setLog] = useState<AttendanceLog | null>(null);
  const [error, setError] = useState("");
  const [countdown, setCountdown] = useState(5);
  const popupOpacity = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<TextInput>(null);

  const isWeb = Platform.OS === "web";
  const topPadding = isWeb ? 67 : insets.top;

  const closePopup = useCallback(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    Animated.parallel([
      Animated.timing(popupOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 0.8, useNativeDriver: true }),
    ]).start(() => {
      setShowPopup(false);
      setMember(null);
      setLog(null);
      setMembershipId("");
      inputRef.current?.focus();
    });
  }, [popupOpacity, scaleAnim]);

  const startCountdown = useCallback(() => {
    setCountdown(5);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownRef.current!);
          closePopup();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [closePopup]);

  const showMemberPopup = useCallback((memberData: Member, logData: AttendanceLog) => {
    setMember(memberData);
    setLog(logData);
    setShowPopup(true);
    Animated.parallel([
      Animated.timing(popupOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 100, friction: 8, useNativeDriver: true }),
    ]).start();
    startCountdown();
  }, [popupOpacity, scaleAnim, startCountdown]);

  const handleCheckIn = useCallback(async () => {
    if (!membershipId.trim()) {
      setError("Please enter a Membership ID");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const memberRes = await fetch(`${BASE_URL}/api/members/${encodeURIComponent(membershipId.trim())}`);
      if (!memberRes.ok) {
        setError("Member not found. Please check the ID.");
        setLoading(false);
        return;
      }
      const memberData: Member = await memberRes.json();

      const logRes = await fetch(`${BASE_URL}/api/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ membershipId: membershipId.trim(), type: checkType }),
      });

      if (!logRes.ok) {
        setError("Failed to log attendance.");
        setLoading(false);
        return;
      }
      const logData: AttendanceLog = await logRes.json();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showMemberPopup(memberData, logData);
    } catch {
      setError("Network error. Please try again.");
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  }, [membershipId, checkType, showMemberPopup]);

  const getStatusColor = (status: string) => {
    if (status === "expired") return Colors.danger;
    if (status === "expiring_soon") return Colors.warning;
    return Colors.success;
  };

  const getStatusLabel = (status: string, days: number) => {
    if (status === "expired") return `Expired ${Math.abs(days)} day${Math.abs(days) !== 1 ? "s" : ""} ago`;
    if (status === "expiring_soon") return `Expires in ${days} day${days !== 1 ? "s" : ""}`;
    return `Active · ${days} days left`;
  };

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <MaterialCommunityIcons name="dumbbell" size={36} color={Colors.primary} />
          <Text style={styles.title}>Gym Access</Text>
          <Text style={styles.subtitle}>Scan membership to check in or out</Text>
        </View>

        <View style={styles.toggleContainer}>
          <Pressable
            style={[styles.toggleBtn, checkType === "entry" && styles.toggleBtnActive]}
            onPress={() => setCheckType("entry")}
          >
            <Feather name="log-in" size={18} color={checkType === "entry" ? "#fff" : Colors.textSecondary} />
            <Text style={[styles.toggleText, checkType === "entry" && styles.toggleTextActive]}>Entry</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, checkType === "exit" && styles.toggleBtnActive]}
            onPress={() => setCheckType("exit")}
          >
            <Feather name="log-out" size={18} color={checkType === "exit" ? "#fff" : Colors.textSecondary} />
            <Text style={[styles.toggleText, checkType === "exit" && styles.toggleTextActive]}>Exit</Text>
          </Pressable>
        </View>

        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>MEMBERSHIP ID</Text>
          <TextInput
            ref={inputRef}
            style={styles.input}
            value={membershipId}
            onChangeText={(t) => { setMembershipId(t); setError(""); }}
            placeholder="Enter ID (e.g. GYM001)"
            placeholderTextColor={Colors.textTertiary}
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={handleCheckIn}
            returnKeyType="go"
          />
          {error ? (
            <View style={styles.errorRow}>
              <Feather name="alert-circle" size={14} color={Colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.checkBtn,
            pressed && styles.checkBtnPressed,
            loading && styles.checkBtnDisabled,
          ]}
          onPress={handleCheckIn}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Feather
                name={checkType === "entry" ? "log-in" : "log-out"}
                size={20}
                color="#fff"
              />
              <Text style={styles.checkBtnText}>
                {checkType === "entry" ? "Check In" : "Check Out"}
              </Text>
            </>
          )}
        </Pressable>

        <View style={styles.hintCard}>
          <Feather name="info" size={16} color={Colors.textSecondary} />
          <Text style={styles.hintText}>
            Enter the member's unique Membership ID to log their entry or exit. Member details will appear for 5 seconds.
          </Text>
        </View>
      </ScrollView>

      <Modal transparent visible={showPopup} animationType="none" onRequestClose={closePopup}>
        <View style={styles.modalOverlay}>
          <Animated.View
            style={[
              styles.popup,
              { opacity: popupOpacity, transform: [{ scale: scaleAnim }] },
            ]}
          >
            {member && log ? (
              <>
                <View style={styles.popupHeader}>
                  <View style={[
                    styles.popupTypeBadge,
                    { backgroundColor: log.type === "entry" ? Colors.success : Colors.accent }
                  ]}>
                    <Feather
                      name={log.type === "entry" ? "log-in" : "log-out"}
                      size={14}
                      color="#fff"
                    />
                    <Text style={styles.popupTypeBadgeText}>
                      {log.type === "entry" ? "CHECKED IN" : "CHECKED OUT"}
                    </Text>
                  </View>
                  <Pressable onPress={closePopup} style={styles.popupClose}>
                    <Feather name="x" size={20} color={Colors.textSecondary} />
                  </Pressable>
                </View>

                <View style={styles.avatarContainer}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {member.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={styles.popupName}>{member.name}</Text>
                <Text style={styles.popupId}>{member.membershipId}</Text>

                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(member.status) + "20" }]}>
                  <View style={[styles.statusDot, { backgroundColor: getStatusColor(member.status) }]} />
                  <Text style={[styles.statusText, { color: getStatusColor(member.status) }]}>
                    {getStatusLabel(member.status, member.daysUntilExpiry)}
                  </Text>
                </View>

                <View style={styles.detailsGrid}>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Package</Text>
                    <Text style={styles.detailValue}>{member.package}</Text>
                  </View>
                  <View style={styles.detailDivider} />
                  <View style={styles.detailItem}>
                    <Text style={styles.detailLabel}>Expires</Text>
                    <Text style={styles.detailValue}>
                      {new Date(member.expiryDate).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </Text>
                  </View>
                  {member.phone ? (
                    <>
                      <View style={styles.detailDivider} />
                      <View style={styles.detailItem}>
                        <Text style={styles.detailLabel}>Phone</Text>
                        <Text style={styles.detailValue}>{member.phone}</Text>
                      </View>
                    </>
                  ) : null}
                </View>

                <View style={styles.countdownBar}>
                  <Text style={styles.countdownText}>Auto-closing in {countdown}s</Text>
                  <View style={styles.countdownTrack}>
                    <View style={[styles.countdownFill, { width: `${(countdown / 5) * 100}%` }]} />
                  </View>
                </View>
              </>
            ) : null}
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "web" ? 34 + 84 : 100,
  },
  header: {
    alignItems: "center",
    paddingTop: 32,
    paddingBottom: 32,
    gap: 8,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: Colors.textPrimary,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  toggleContainer: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
  },
  toggleBtnActive: {
    backgroundColor: Colors.primary,
  },
  toggleText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textSecondary,
  },
  toggleTextActive: {
    color: "#fff",
  },
  inputCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    gap: 12,
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textSecondary,
    letterSpacing: 1,
  },
  input: {
    fontSize: 24,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textPrimary,
    letterSpacing: 2,
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: Colors.primary,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  errorText: {
    fontSize: 13,
    color: Colors.danger,
    fontFamily: "Inter_400Regular",
  },
  checkBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  checkBtnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  checkBtnDisabled: {
    opacity: 0.6,
  },
  checkBtnText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  hintCard: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    alignItems: "flex-start",
  },
  hintText: {
    flex: 1,
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  popup: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 24,
    padding: 24,
    width: "100%",
    maxWidth: 380,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  popupHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  popupTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  popupTypeBadgeText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: 0.5,
  },
  popupClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarContainer: {
    alignItems: "center",
    marginBottom: 16,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primary + "30",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  avatarText: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: Colors.primary,
  },
  popupName: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.textPrimary,
    textAlign: "center",
    marginBottom: 4,
  },
  popupId: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.textSecondary,
    textAlign: "center",
    marginBottom: 16,
    letterSpacing: 1,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 20,
    alignSelf: "center",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  detailsGrid: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  detailItem: {
    flex: 1,
    minWidth: 100,
    gap: 4,
  },
  detailDivider: {
    width: 1,
    backgroundColor: Colors.surfaceBorder,
    alignSelf: "stretch",
  },
  detailLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  detailValue: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textPrimary,
  },
  countdownBar: {
    gap: 8,
  },
  countdownText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
    textAlign: "center",
  },
  countdownTrack: {
    height: 3,
    backgroundColor: Colors.surfaceBorder,
    borderRadius: 2,
    overflow: "hidden",
  },
  countdownFill: {
    height: "100%",
    backgroundColor: Colors.primary,
    borderRadius: 2,
  },
  accent: Colors.accent,
});
