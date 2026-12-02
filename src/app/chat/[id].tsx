import {
  MessageList,
  type MessageListHandle,
} from "@/components/chat/message-list";
import { AppChatComposer } from "@/components/composer/composer";
import { getConversation } from "@/lib/api";
import { sendChatMessage } from "@/lib/chat-stream";
import { ChatProvider, useChat, useChatStoreApi } from "@/store/chat-store";
import { useDraftStore } from "@/store/draft-store";
import { useSettingsStore } from "@/store/settings-store";
import type { Skill } from "@/types/chat";
import { useLocalSearchParams } from "expo-router";
import { Drawer } from "expo-router/drawer";
import { Spinner, useToast } from "heroui-native";
import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

function ChatScreenContent({ conversationId }: { conversationId: string }) {
  const insets = useSafeAreaInsets();
  const { toast } = useToast();
  const store = useChatStoreApi();
  const { status, messages } = useChat();
  const model = useSettingsStore((s) => s.model);
  const listRef = useRef<MessageListHandle>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [title, setTitle] = useState("");

  // The conversation that this screen instance has already initialized. React invokes mount
  // effects twice in development, and the first invocation clears the draft, so without this
  // guard the second one would mistake a new conversation for a history navigation.
  const initializedRef = useRef<string | null>(null);

  const send = ({ text, skills }: { text: string; skills?: Skill[] }) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    void sendChatMessage({
      conversationId,
      // In-conversation turns send plain text (skills ride in metadata), matching the web
      // reference; only the first turn from the new-chat draft sends the markdown form.
      request: {
        model,
        text,
        metadata: { skills },
      },
      store,
      signal: controller.signal,
      onTurnStarted: () => listRef.current?.scrollToLatest(),
    });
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
      send({ text: message.content, skills: message.skills });
      return;
    }

    // Either navigated from the history list, or the draft belongs to another conversation.
    clearDraft();
    const { setStatus, hydrate } = store.getState();
    setStatus("loading");
    getConversation(conversationId)
      .then((view) => {
        if (view) {
          setTitle(view.title);
          hydrate(view.messages);
        } else {
          toast.show({ label: "Conversation not found", variant: "danger" });
        }
      })
      .catch(() => {
        toast.show({ label: "Failed to load conversation", variant: "danger" });
      })
      .finally(() => {
        setStatus("idle");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Abort an in-flight stream when leaving the screen.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const streaming = status === "sending" || status === "streaming";
  const lastMessage = messages.at(-1);
  const composerStatus =
    lastMessage?.role === "assistant" && lastMessage.hasError
      ? ({ type: "error", message: "Something went wrong" } as const)
      : undefined;

  // The drawer's native header sits above each screen's KeyboardAvoidingView; the offset tells the
  // avoiding view how far below the screen top it lives (header height differs per platform).
  const HEADER_HEIGHT = Platform.OS === "ios" ? 44 : 56;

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
      <View
        className="flex-1 bg-background"
        style={{ paddingBottom: insets.bottom }}
      >
        {status === "loading" ? (
          <Spinner className="m-auto" />
        ) : (
          <MessageList ref={listRef} />
        )}
        <View className="px-3">
          <AppChatComposer
            streaming={streaming}
            disabled={status === "loading"}
            onStop={() => abortRef.current?.abort()}
            status={composerStatus}
            onSubmit={send}
          />
          <Text className="pb-1 pt-1.5 text-center text-xs text-muted">
            AI can make mistakes.
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
