import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  Animated,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "";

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

function getStatusColor(status: string) {
  if (status === "expired") return Colors.danger;
  if (status === "expiring_soon") return Colors.warning;
  return Colors.success;
}

function getStatusLabel(status: string, days: number) {
  if (status === "expired") return "Expired";
  if (status === "expiring_soon") return `${days}d left`;
  return "Active";
}

function formatTime(timestamp: string) {
  try {
    return new Date(timestamp).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "";
  }
}

function formatDate(timestamp: string) {
  try {
    const date = new Date(timestamp);
    const today = new Date();
    if (date.toDateString() === today.toDateString()) return "Today";
    return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

function LogCard({ item, isNew }: { item: AttendanceLog; isNew: boolean }) {
  const slideAnim = useRef(new Animated.Value(isNew ? -60 : 0)).current;
  const opacityAnim = useRef(new Animated.Value(isNew ? 0 : 1)).current;
  const statusColor = getStatusColor(item.status);

  useEffect(() => {
    if (isNew) {
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 80,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, []);

  return (
    <Animated.View
      style={[
        styles.card,
        {
          borderLeftColor: statusColor,
          transform: [{ translateY: slideAnim }],
          opacity: opacityAnim,
        },
      ]}
    >
      <View style={styles.cardLeft}>
        <View
          style={[
            styles.typeIcon,
            {
              backgroundColor:
                item.type === "entry"
                  ? Colors.success + "20"
                  : Colors.accent + "20",
            },
          ]}
        >
          <Feather
            name={item.type === "entry" ? "log-in" : "log-out"}
            size={18}
            color={item.type === "entry" ? Colors.success : Colors.accent}
          />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.memberName} numberOfLines={1}>
            {item.memberName}
          </Text>
          <Text style={styles.memberId}>{item.membershipId}</Text>
          <View style={styles.packageRow}>
            <MaterialCommunityIcons
              name="dumbbell"
              size={12}
              color={Colors.textSecondary}
            />
            <Text style={styles.packageText} numberOfLines={1}>
              {item.package}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.cardRight}>
        <View style={[styles.statusPill, { backgroundColor: statusColor + "20" }]}>
          <Text style={[styles.statusPillText, { color: statusColor }]}>
            {getStatusLabel(item.status, item.daysUntilExpiry)}
          </Text>
        </View>
        <Text style={styles.timeText}>{formatTime(item.timestamp)}</Text>
        <Text style={styles.dateText}>{formatDate(item.timestamp)}</Text>
      </View>
    </Animated.View>
  );
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const prevIdsRef = useRef<Set<string>>(new Set());
  const isWeb = Platform.OS === "web";
  const topPadding = isWeb ? 67 : insets.top;

  const todayStr = new Date().toDateString();
  const todayEntry = logs.filter(
    (l) => new Date(l.timestamp).toDateString() === todayStr && l.type === "entry"
  ).length;
  const todayExit = logs.filter(
    (l) => new Date(l.timestamp).toDateString() === todayStr && l.type === "exit"
  ).length;
  const insideNow = Math.max(0, todayEntry - todayExit);

  const fetchLogs = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await fetch(`${BASE_URL}/api/attendance?limit=50`);
      if (res.ok) {
        const data: AttendanceLog[] = await res.json();
        setLogs((prev) => {
          const prevIds = prevIdsRef.current;
          const incomingIds = new Set(data.map((l) => l.id));
          const newOnes = new Set([...incomingIds].filter((id) => !prevIds.has(id)));
          setNewIds(newOnes);
          prevIdsRef.current = incomingIds;
          return data;
        });
      }
    } catch (e) {
      console.error("fetchLogs error:", e);
    }
    setRefreshing(false);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(() => fetchLogs(), 5000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Live Feed</Text>
          <Text style={styles.subtitle}>Refreshes every 5 seconds</Text>
        </View>
        <View style={styles.liveIndicator}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Feather name="log-in" size={20} color={Colors.success} />
          <Text style={styles.statNumber}>{todayEntry}</Text>
          <Text style={styles.statLabel}>Entries</Text>
        </View>
        <View style={styles.statCard}>
          <Feather name="log-out" size={20} color={Colors.accent} />
          <Text style={styles.statNumber}>{todayExit}</Text>
          <Text style={styles.statLabel}>Exits</Text>
        </View>
        <View style={[styles.statCard, styles.statCardHighlight]}>
          <MaterialCommunityIcons
            name="account-group"
            size={20}
            color={Colors.primary}
          />
          <Text style={[styles.statNumber, { color: Colors.primary }]}>
            {insideNow}
          </Text>
          <Text style={styles.statLabel}>Inside Now</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Loading attendance logs...</Text>
        </View>
      ) : logs.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Feather name="activity" size={40} color={Colors.textTertiary} />
          <Text style={styles.emptyTitle}>No activity yet</Text>
          <Text style={styles.emptyText}>
            Check-ins and check-outs will appear here
          </Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <LogCard item={item} isNew={newIds.has(item.id)} />
          )}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: isWeb ? 34 + 84 : 100 },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={logs.length > 0}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchLogs(true)}
              tintColor={Colors.primary}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: Colors.textPrimary,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  liveIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.danger + "20",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.danger + "40",
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.danger,
  },
  liveText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: Colors.danger,
    letterSpacing: 1,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
  },
  statCardHighlight: {
    borderColor: Colors.primary + "40",
    backgroundColor: Colors.primary + "10",
  },
  statNumber: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.textPrimary,
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: Colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    borderLeftWidth: 4,
  },
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  typeIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cardInfo: {
    gap: 3,
    flex: 1,
  },
  memberName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textPrimary,
  },
  memberId: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  packageRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  packageText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
  },
  cardRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  timeText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textPrimary,
  },
  dateText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingBottom: 100,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: Colors.textPrimary,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.textSecondary,
    textAlign: "center",
    paddingHorizontal: 40,
  },
});
