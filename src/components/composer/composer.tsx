import { View } from "react-native";
import { ChatComposer, type ChatComposerValue } from "./chat-composer";
import { ModelSelect } from "./model-select";
import { SkillSelect } from "./skill-select";

interface AppChatComposerProps {
  streaming?: boolean;
  disabled?: boolean;
  onStop?: () => void;
  status?: { type: "error" | "warning"; message: string };
  onSubmit: (value: ChatComposerValue) => void;
}

/**
 * The app's wired composer: foot actions are the skill ("+") and model selectors,
 * matching the web's BaseChatComposer composition.
 */
export function AppChatComposer({
  streaming,
  disabled,
  onStop,
  status,
  onSubmit,
}: AppChatComposerProps) {
  return (
    <ChatComposer
      input={{ placeholder: "Ask anything…" }}
      footActions={
        <View className="flex-row items-center gap-1">
          <SkillSelect />
          <ModelSelect />
        </View>
      }
      streaming={streaming}
      disabled={disabled}
      onStop={onStop}
      status={status}
      onSubmit={onSubmit}
    />
  );
}
