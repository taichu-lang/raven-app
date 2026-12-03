import type { ReactNode } from "react";
import { View } from "react-native";
import { ChatComposer, type ChatComposerValue } from "./chat-composer";
import { ModelSelect } from "./model-select";
import { SkillSelect } from "./skill-select";

interface AppChatComposerProps {
  disabled?: boolean;
  /** Drawer slot above the input: progress notifications, human-in-the-loop questions. */
  drawer?: ReactNode;
  status?: { type: "error" | "warning"; message: string };
  onSubmit: (value: ChatComposerValue) => void;
}

/**
 * The app's wired composer (web reference: base-ui/core/chat/Composer.tsx): foot actions are the
 * skill ("+") and model selectors. Send/stop state comes from the conversation's chat store.
 */
export function AppChatComposer({ disabled, drawer, status, onSubmit }: AppChatComposerProps) {
  return (
    <ChatComposer
      input={{ placeholder: "Ask anything…" }}
      drawer={drawer}
      footActions={
        <View className="flex-row items-center gap-1">
          <SkillSelect />
          <ModelSelect />
        </View>
      }
      disabled={disabled}
      status={status}
      onSubmit={onSubmit}
    />
  );
}
