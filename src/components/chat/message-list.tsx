import { useChat } from "@/store/chat-store";
import type { Message } from "@/types/chat";
import { BlurView } from "expo-blur";
import { Spinner, useThemeColor } from "heroui-native";
import { ArrowDownIcon } from "lucide-react-native";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useUniwind } from "uniwind";
import { MessageBubble } from "./message-bubble";

export interface MessageListHandle {
  /** Scroll to the newest message (visual bottom of the inverted list). */
  scrollToLatest: (animated?: boolean) => void;
}

/** Distance from offset 0 (visual bottom of the inverted list) still considered "at bottom". */
const BOTTOM_THRESHOLD = 64;

/**
 * Inverted message list: index 0 is the newest message (visual bottom). When the user is at the
 * bottom, growth of the streaming message keeps them pinned; when scrolled up, their position is
 * preserved — no scroll-jacking during streaming. A floating jump-to-bottom button appears
 * whenever the user is not at the bottom (e.g. new content streams in while scrolled up).
 */
export const MessageList = forwardRef<MessageListHandle>(
  function MessageList(_, ref) {
    const { messages, streamingMessage, status } = useChat();
    const { theme } = useUniwind();
    const foreground = useThemeColor("foreground");
    const listRef = useRef<FlatList<Message>>(null);
    const [atBottom, setAtBottom] = useState(true);

    useImperativeHandle(ref, () => ({
      scrollToLatest: (animated = true) =>
        listRef.current?.scrollToOffset({ offset: 0, animated }),
    }));

    // Inverted: newest first. The streaming message is always newer than completed ones.
    const data: Message[] = streamingMessage
      ? [streamingMessage, ...[...messages].reverse()]
      : [...messages].reverse();

    if (data.length === 0) {
      return (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-center text-sm text-muted">
            Start the conversation below.
          </Text>
        </View>
      );
    }

    const sending = status === "sending" && !streamingMessage;

    const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // React bails out of re-rendering when the value is unchanged, so this is cheap.
      setAtBottom(event.nativeEvent.contentOffset.y < BOTTOM_THRESHOLD);
    };

    return (
      <View className="flex-1">
        <FlatList
          ref={listRef}
          inverted
          data={data}
          keyExtractor={(message, index) => message.id || `streaming-${index}`}
          renderItem={({ item }) => <MessageBubble message={item} />}
          // ListHeaderComponent renders at the data start = visual bottom when inverted; it is not
          // counter-transformed, so flip it back manually.
          ListHeaderComponent={
            sending ? (
              <View
                className="flex-row items-center gap-2 px-4 py-2"
                style={{ transform: [{ scaleY: -1 }] }}
              >
                <Spinner size="sm" />
                <Text className="text-xs text-muted">Thinking…</Text>
              </View>
            ) : undefined
          }
          contentContainerStyle={{ paddingVertical: 8 }}
          initialNumToRender={12}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={32}
        />
        {!atBottom && (
          <View
            className="absolute bottom-3 left-0 right-0 items-center"
            pointerEvents="box-none"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Jump to latest message"
              onPress={() =>
                listRef.current?.scrollToOffset({ offset: 0, animated: true })
              }
              className="h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border shadow-overlay"
            >
              {/* backdrop-blur-* is web-only; real translucency over the
                  scrolling list needs expo-blur. Intensities mirror
                  heroui-native's own overlay blur (50 light / 75 dark). */}
              <BlurView
                tint={theme === "dark" ? "dark" : "light"}
                intensity={theme === "dark" ? 75 : 50}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <View
                style={StyleSheet.absoluteFill}
                className="bg-overlay/70 dark:bg-default-soft"
                pointerEvents="none"
              />
              <ArrowDownIcon size={18} color={foreground} />
            </Pressable>
          </View>
        )}
      </View>
    );
  },
);
