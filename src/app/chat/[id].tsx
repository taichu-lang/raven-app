import { NotificationDrawer } from "@/components/chat/notification-drawer";
import { TurnList, type TurnListHandle } from "@/components/chat/turn-list";
import type { ChatComposerValue } from "@/components/composer/chat-composer";
import { AppChatComposer } from "@/components/composer/composer";
import { getConversation } from "@/lib/api";
import { sendChatMessage, type ChatRequest } from "@/lib/chat-stream";
import { ChatProvider, useChat, useChatStoreApi } from "@/store/chat-store";
import { useDraftStore } from "@/store/draft-store";
import { useLocalSearchParams } from "expo-router";
import { Drawer } from "expo-router/drawer";
import { Spinner, useToast } from "heroui-native";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// The drawer's native header sits above each screen's KeyboardAvoidingView; the offset tells the
// avoiding view how far below the screen top it lives (header height differs per platform).
const HEADER_HEIGHT = Platform.OS === "ios" ? 44 : 56;

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // key={id}: switching conversations remounts the provider, resetting the store (and dropping
  // any in-flight stream) — the pure cleanup strategy of the web reference.
  return (
    <ChatProvider key={id}>
      <ChatScreenContent conversationId={id} />
    </ChatProvider>
  );
}

/** Web reference: base-ui/core/chat/ChatPageContent.tsx. */
function ChatScreenContent({ conversationId }: { conversationId: string }) {
  const insets = useSafeAreaInsets();
  const { toast } = useToast();
  const store = useChatStoreApi();
  const loading = useChat((s) => s.loading);
  const listRef = useRef<TurnListHandle>(null);
  const [title, setTitle] = useState("");

  // The conversation this screen instance has already initialized. React invokes mount effects
  // twice in development, and the first invocation clears the draft, so without this guard the
  // second one would mistake a new conversation for a history navigation.
  const initializedRef = useRef<string | null>(null);

  const send = (request: ChatRequest) => {
    void sendChatMessage({
      conversationId,
      request,
      store,
      onTurnStarted: () => listRef.current?.scrollToLatest(),
      onConversationCreated: (conversation) => setTitle(conversation.title),
      onError: () => toast.show({ label: "The request failed", variant: "danger" }),
    });
  };

  const handleSubmit = ({ markdown, skills }: ChatComposerValue) => {
    // markdown carries each skill as `<skill>` xml, same as the draft (first message) path.
    send({ text: markdown, metadata: { skills } });
  };

  // Resume the paused turn: same endpoint, no new user message, only the answers.
  const handleAnswer = (call: { id: string; name: string }, answers: Record<string, string>) => {
    send({ resume: { id: call.id, name: call.name, answers } });
  };

  useEffect(() => {
    if (initializedRef.current === conversationId) {
      return;
    }
    initializedRef.current = conversationId;

    const { message, clearDraft } = useDraftStore.getState();
    // A matching draft means the message was submitted from the new-chat screen, which only
    // stores it and navigates here; the conversation itself is created by this first turn.
    if (message?.conversationID === conversationId) {
      clearDraft();
      send({ text: message.content, metadata: { skills: message.skills } });
      return;
    }

    // Either navigated from the history list, or the draft belongs to another conversation.
    clearDraft();
    const { setLoading, hydrate } = store.getState().actions;
    setLoading(true);
    getConversation(conversationId)
      .then((view) => {
        if (view) {
          setTitle(view.title);
          hydrate(view.turns ?? []);
        } else {
          toast.show({ label: "Conversation not found", variant: "danger" });
        }
      })
      .catch(() => {
        toast.show({ label: "Failed to load conversation", variant: "danger" });
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Abort an in-flight stream when leaving the screen.
  useEffect(() => {
    return () => store.getState().abortController?.abort();
  }, [store]);

  return (
    // Edge-to-edge Android never resizes the window for the keyboard — the avoiding view from
    // react-native-keyboard-controller is what lifts the composer above it, on both platforms.
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
    >
      <Drawer.Screen options={{ title }} />
      {/* The bottom safe-area inset belongs on the screen container, not on the composer
          wrapper: content added below the composer later stays inside the safe area, and
          removing this padding while the keyboard is open (see docs/keyboard-handling.md)
          is a single-site change. */}
      <View className="flex-1 bg-background" style={{ paddingBottom: insets.bottom }}>
        {loading ? <Spinner className="m-auto" /> : <TurnList ref={listRef} />}
        <View className="px-3">
          <AppChatComposer
            disabled={loading}
            drawer={<NotificationDrawer onAnswer={handleAnswer} />}
            onSubmit={handleSubmit}
          />
          <Text className="pb-1 pt-1.5 text-center text-xs text-muted">
            AI can make mistakes.
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
