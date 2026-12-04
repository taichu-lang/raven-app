import { Logo } from "@/components/ui/logo";
import { getBalance } from "@/lib/api";
import { useAuthStore } from "@/store/auth-store";
import { useConversationsStore } from "@/store/conversations-store";
import { getUserName } from "@/types/chat";
import { usePathname, useRouter } from "expo-router";
import {
  useDrawerStatus,
  type DrawerContentComponentProps,
} from "expo-router/drawer";
import {
  Avatar,
  Button,
  Card,
  Spinner,
  useThemeColor,
  useToast,
} from "heroui-native";
import { LogOut, Settings, SquarePen } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";

// Uniwind only maps `className` on core RN components; third-party ones must be wrapped.
const SafeAreaView = withUniwind(RNSafeAreaView);

/** Credits are decimal strings; show two decimals. */
function formatCredits(balance: string): string {
  const value = Number(balance);
  return Number.isFinite(value) ? value.toFixed(2) : balance;
}

function ProfileAction({
  children,
  text,
  onPress,
}: {
  children: React.ReactNode;
  text: string;
  onPress?: () => void;
}) {
  return (
    <Pressable className="flex-col items-center gap-1" onPress={onPress}>
      {children}
      <Text className="text-xs text-center">{text}</Text>
    </Pressable>
  );
}

function ProfileCard() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const muted = useThemeColor("muted");
  const { toast } = useToast();
  const drawerStatus = useDrawerStatus();
  const [balance, setBalance] = useState<string | null>(null);

  // Refresh the balance each time the drawer opens; it changes with every turn.
  useEffect(() => {
    if (drawerStatus !== "open") return;
    let cancelled = false;
    getBalance()
      .then((b) => !cancelled && setBalance(b.balance))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [drawerStatus]);

  const name = user ? getUserName(user) : "";

  return (
    <Card variant="default" className="mx-3 gap-3 p-3">
      <View className="flex-row items-center gap-3">
        <Avatar size="sm" alt={name || "User"}>
          <Avatar.Fallback>
            {(name.slice(0, 2) ?? "?").toUpperCase()}
          </Avatar.Fallback>
        </Avatar>
        <View className="flex-1">
          <Card.Title numberOfLines={1} className="text-sm">
            {name || "Signed in"}
          </Card.Title>
          {balance !== null && (
            <Card.Description className="text-xs">
              {formatCredits(balance)} credits
            </Card.Description>
          )}
        </View>
      </View>

      <Card.Footer className="flex-row gap-4 justify-between px-4">
        <ProfileAction
          text="Settings"
          onPress={() => toast.show({ label: "Settings coming soon" })}
        >
          <Settings size={16} color={muted} />
        </ProfileAction>
        <ProfileAction text="Sign out" onPress={() => void logout()}>
          <LogOut size={16} color={muted} />
        </ProfileAction>
      </Card.Footer>
    </Card>
  );
}

export function ChatDrawerContent({ navigation }: DrawerContentComponentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const status = useAuthStore((s) => s.status);
  const accentForeground = useThemeColor("accent-foreground");
  const { conversations, loading, loadingMore, refresh, loadMore } =
    useConversationsStore();

  const refreshRecents = useCallback(async () => {
    try {
      await refresh();
    } catch {
      toast.show({ label: "Failed to load conversations", variant: "danger" });
    }
  }, [refresh, toast]);

  // The list is loaded only when the drawer opens (never from turn events), so it picks up new
  // conversations and titles generated since the last open. Silent once there is something to
  // show, so reopening the drawer does not flash the pull-to-refresh spinner.
  const drawerStatus = useDrawerStatus();
  useEffect(() => {
    if (status !== "authenticated" || drawerStatus !== "open") return;
    const silent = useConversationsStore.getState().conversations.length > 0;
    refresh({ silent }).catch(() => {
      toast.show({ label: "Failed to load conversations", variant: "danger" });
    });
  }, [status, drawerStatus, refresh, toast]);

  if (status !== "authenticated") {
    return null;
  }

  const goNewChat = () => {
    navigation.closeDrawer();
    router.push("/");
  };

  const goConversation = (conversationId: string) => {
    navigation.closeDrawer();
    router.push({ pathname: "/chat/[id]", params: { id: conversationId } });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-4 pb-4 pt-4">
        <Logo />
      </View>

      <ProfileCard />

      <View className="flex-1">
        <Text className="px-4 pb-1 pt-4 text-xs font-medium text-muted">
          Recents
        </Text>

        {loading && conversations.length === 0 ? (
          <Spinner className="mt-6 self-center" />
        ) : (
          <FlatList
            className="flex-1"
            data={conversations}
            keyExtractor={(c) => c.conversation_id}
            renderItem={({ item }) => {
              const active = pathname === `/chat/${item.conversation_id}`;
              return (
                <Pressable
                  onPress={() => goConversation(item.conversation_id)}
                  className={`mx-2 rounded-lg px-3 py-2.5 active:bg-surface-secondary ${
                    active ? "bg-surface-secondary" : ""
                  }`}
                >
                  <Text numberOfLines={1} className="text-sm text-foreground">
                    {item.title || "Untitled"}
                  </Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text className="px-4 pt-2 text-sm text-muted">
                No conversations yet.
              </Text>
            }
            ListFooterComponent={
              loadingMore ? (
                <Spinner size="sm" className="my-3 self-center" />
              ) : undefined
            }
            onEndReached={() => {
              loadMore().catch(() => {});
            }}
            onEndReachedThreshold={0.5}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={() => void refreshRecents()}
              />
            }
            // Leave room so the last item can scroll above the floating New chat button.
            contentContainerStyle={{ paddingBottom: 80 }}
          />
        )}

        {/* Floating New chat button over the bottom of the conversation list. */}
        <View
          style={{ pointerEvents: "box-none" }}
          className="absolute inset-x-0 bottom-0 px-10 pb-3"
        >
          <Button
            variant="primary"
            className="shadow-lg"
            onPress={goNewChat}
            size="sm"
          >
            <SquarePen size={16} color={accentForeground} />
            <Button.Label>New chat</Button.Label>
          </Button>
        </View>
      </View>
    </SafeAreaView>
  );
}
