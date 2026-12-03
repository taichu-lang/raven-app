import { getBalance } from "@/lib/api";
import { useAuthStore } from "@/store/auth-store";
import { useConversationsStore } from "@/store/conversations-store";
import { getUserName } from "@/types/chat";
import { usePathname, useRouter } from "expo-router";
import { useDrawerStatus, type DrawerContentComponentProps } from "expo-router/drawer";
import { Avatar, Button, Spinner, useThemeColor, useToast } from "heroui-native";
import { LogOut, SquarePen } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/** Credits are decimal strings; show two decimals. */
function formatCredits(balance: string): string {
  const value = Number(balance);
  return Number.isFinite(value) ? value.toFixed(2) : balance;
}

function AccountFooter() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const muted = useThemeColor("muted");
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
    <View className="flex-row items-center gap-3 border-t border-separator px-4 py-3">
      <Avatar size="sm" alt={name || "User"}>
        <Avatar.Fallback>{(name[0] ?? "?").toUpperCase()}</Avatar.Fallback>
      </Avatar>
      <View className="flex-1">
        <Text numberOfLines={1} className="text-sm font-medium text-foreground">
          {name || "Signed in"}
        </Text>
        {balance !== null && (
          <Text className="text-xs text-muted">{formatCredits(balance)} credits</Text>
        )}
      </View>
      <Button
        isIconOnly
        size="sm"
        variant="ghost"
        accessibilityLabel="Sign out"
        onPress={() => void logout()}
      >
        <LogOut size={18} color={muted} />
      </Button>
    </View>
  );
}

export function ChatDrawerContent({ navigation }: DrawerContentComponentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const status = useAuthStore((s) => s.status);
  const { conversations, loading, loadingMore, refresh, loadMore } = useConversationsStore();

  const refreshRecents = useCallback(async () => {
    try {
      await refresh();
    } catch {
      toast.show({ label: "Failed to load conversations", variant: "danger" });
    }
  }, [refresh, toast]);

  useEffect(() => {
    if (status === "authenticated") {
      void refreshRecents();
    }
  }, [status, refreshRecents]);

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
      <Text className="px-4 pb-4 pt-4 text-2xl font-bold text-foreground">Raven</Text>

      <View className="px-3 pb-2">
        <Button variant="secondary" onPress={goNewChat}>
          <SquarePen size={16} />
          <Button.Label>New chat</Button.Label>
        </Button>
      </View>

      <Text className="px-4 pb-1 pt-4 text-xs font-medium text-muted">Recents</Text>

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
            <Text className="px-4 pt-2 text-sm text-muted">No conversations yet.</Text>
          }
          ListFooterComponent={
            loadingMore ? <Spinner size="sm" className="my-3 self-center" /> : undefined
          }
          onEndReached={() => {
            loadMore().catch(() => {});
          }}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={() => void refreshRecents()} />
          }
          contentContainerStyle={{ paddingBottom: 16 }}
        />
      )}

      <AccountFooter />
    </SafeAreaView>
  );
}
