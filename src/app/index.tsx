import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { Platform, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ChatComposerValue } from "@/components/composer/chat-composer";
import { AppChatComposer } from "@/components/composer/composer";
import { useDraftStore } from "@/store/draft-store";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// The drawer's native header sits above each screen's KeyboardAvoidingView; the offset tells the
// avoiding view how far below the screen top it lives (header height differs per platform).
const HEADER_HEIGHT = Platform.OS === "ios" ? 44 : 56;

/**
 * New-chat screen (web reference: the landing DraftComposer). The first message is stored as a
 * draft and sent from the conversation screen, so the streaming logic lives in exactly one place.
 */
export default function NewChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setDraft = useDraftStore((s) => s.setDraft);

  const handleSubmit = ({ markdown, skills }: ChatComposerValue) => {
    const conversationID = Crypto.randomUUID();
    setDraft({ conversationID, content: markdown, skills });
    router.push({ pathname: "/chat/[id]", params: { id: conversationID } });
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // Edge-to-edge Android never resizes the window for the keyboard — the avoiding view from
      // react-native-keyboard-controller is what lifts the composer above it, on both platforms.
      behavior="padding"
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
    >
      {/* The bottom safe-area inset belongs on the screen container, not on the composer
          wrapper — see the comment in chat/[id].tsx. */}
      <View
        className="flex-1 bg-background"
        style={{ paddingBottom: insets.bottom }}
      >
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-3xl font-semibold text-foreground">
            {greeting()}
          </Text>
        </View>
        <View className="px-3">
          <AppChatComposer onSubmit={handleSubmit} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
