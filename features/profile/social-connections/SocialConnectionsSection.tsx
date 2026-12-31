import { Pressable, StyleSheet, Text, View } from "react-native";
import { SurfaceCard } from "@/components/ui/SurfaceCard";
import { palette } from "@/constants/design-tokens";
import { ProfileSectionFeedback } from "@/features/profile/view/components/ProfileSectionFeedback";
import { useSocialConnectionsViewModel } from "./useSocialConnectionsViewModel";

const TITLE = "소셜 계정 연동";

export function SocialConnectionsSection() {
  const { rows, isLoading, isError, connectingProvider, handleConnect, handleRetry } =
    useSocialConnectionsViewModel();

  if (isLoading || isError) {
    return <ProfileSectionFeedback title={TITLE} isLoading={isLoading} onRetry={handleRetry} />;
  }

  return (
    <View style={styles.section}>
      <Text style={styles.title}>{TITLE}</Text>
      <SurfaceCard style={styles.card}>
        {rows.map(({ provider, label, isConnected, canConnect }, index) => (
          <View key={provider} style={[styles.row, index < rows.length - 1 && styles.rowBorder]}>
            <Text style={styles.label}>{label}</Text>
            {isConnected || !canConnect ? (
              <Text style={styles.status}>{isConnected ? "연동됨" : "이 기기에서 연동 불가"}</Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label} 계정 연동`}
                disabled={connectingProvider !== null}
                onPress={() => void handleConnect(provider)}
                style={styles.button}
              >
                <Text style={styles.action}>
                  {connectingProvider === provider ? "연동 중" : "연동하기"}
                </Text>
              </Pressable>
            )}
          </View>
        ))}
      </SurfaceCard>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { fontSize: 14, fontWeight: "600", color: palette.black },
  card: { backgroundColor: palette.white, borderColor: palette.dark_gray },
  row: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.dark_gray },
  label: { fontSize: 14, fontWeight: "500", color: palette.black },
  status: { fontSize: 13, color: palette.icon },
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  action: { fontSize: 13, fontWeight: "600", color: palette.green_deep },
});
