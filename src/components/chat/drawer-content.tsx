import { useConversationsStore } from "@/store/conversations-store";
import { usePathname, useRouter } from "expo-router";
import type { DrawerContentComponentProps } from "expo-router/drawer";
import { Button, Spinner, useToast } from "heroui-native";
import { SquarePen } from "lucide-react-native";
import { useCallback, useEffect } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function ChatDrawerContent({ navigation }: DrawerContentComponentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const { conversations, loading, refresh } = useConversationsStore();

  const refreshRecents = useCallback(async () => {
    try {
      await refresh();
    } catch {
      toast.show({ label: "Failed to load conversations", variant: "danger" });
    }
  }, [refresh, toast]);

  useEffect(() => {
    void refreshRecents();
  }, [refreshRecents]);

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
      <Text className="px-4 pb-4 text-2xl font-bold text-foreground pt-4">
        Raven
      </Text>

      <View className="px-3 pb-2">
        <Button variant="secondary" onPress={goNewChat}>
          <SquarePen size={16} />
          <Button.Label>New chat</Button.Label>
        </Button>
      </View>

      <Text className="px-4 pb-1 pt-4 text-xs font-medium text-muted">
        Recents
      </Text>

      {loading && conversations.length === 0 ? (
        <Spinner className="mt-6 self-center" />
      ) : (
        <FlatList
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
          contentContainerStyle={{ paddingBottom: 16 }}
        />
      )}
    </SafeAreaView>
  );
}
