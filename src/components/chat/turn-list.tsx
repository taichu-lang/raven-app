import { useChat } from "@/store/chat-store";
import type { Turn } from "@/types/chat";
import { BlurView } from "expo-blur";
import { useThemeColor } from "heroui-native";
import { ArrowDownIcon } from "lucide-react-native";
import { useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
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
import { ChatTurn } from "./chat-turn";

// Web reference: hero-next/blocks/chat/ChatTurnList.tsx (virtualized by turn).

export interface TurnListHandle {
  /** Scroll to the newest turn (visual bottom of the inverted list). */
  scrollToLatest: (animated?: boolean) => void;
}

/** Distance from offset 0 (visual bottom of the inverted list) still considered "at bottom". */
const BOTTOM_THRESHOLD = 64;

interface Row {
  turn: Turn;
  active: boolean;
}

/**
 * Inverted list of turns: index 0 is the turn in flight (or the newest one) at the visual bottom.
 * When the user is at the bottom, growth of the streaming turn keeps them pinned; when scrolled
 * up, their position is preserved. A floating jump-to-bottom button appears whenever the user is
 * not at the bottom.
 */
export function TurnList({ ref }: { ref?: Ref<TurnListHandle> }) {
  const turns = useChat((s) => s.turns);
  const activeTurn = useChat((s) => s.turn);
  const draft = useChat((s) => s.draft);
  const { theme } = useUniwind();
  const foreground = useThemeColor("foreground");
  const listRef = useRef<FlatList<Row>>(null);
  const [atBottom, setAtBottom] = useState(true);

  useImperativeHandle(ref, () => ({
    scrollToLatest: (animated = true) => listRef.current?.scrollToOffset({ offset: 0, animated }),
  }));

  const rows = useMemo<Row[]>(() => {
    const settled = turns.map((turn) => ({ turn, active: false })).reverse();
    return activeTurn ? [{ turn: activeTurn, active: true }, ...settled] : settled;
  }, [turns, activeTurn]);

  if (rows.length === 0) {
    return (
      <View className="flex-1 items-center justify-center px-8">
        <Text className="text-center text-sm text-muted">Start the conversation below.</Text>
      </View>
    );
  }

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // React bails out of re-rendering when the value is unchanged, so this is cheap.
    setAtBottom(event.nativeEvent.contentOffset.y < BOTTOM_THRESHOLD);
  };

  return (
    <View className="flex-1">
      <FlatList
        ref={listRef}
        inverted
        data={rows}
        // turn_seq is unique within a conversation and identical for the active turn and its
        // settled form (conversation_id only arrives with turn.end), so settling does not remount.
        keyExtractor={(row) => `turn-${row.turn.turn_seq}`}
        renderItem={({ item }) => (
          <ChatTurn turn={item.turn} draft={item.active ? draft : null} />
        )}
        contentContainerStyle={{ paddingVertical: 8 }}
        initialNumToRender={6}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={32}
      />
      {!atBottom && (
        <View className="absolute bottom-3 left-0 right-0 items-center" pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to latest message"
            onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
            className="h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-border shadow-overlay"
          >
            {/* backdrop-blur-* is web-only; real translucency over the scrolling list needs
                expo-blur. Intensities mirror heroui-native's own overlay blur. */}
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
}
