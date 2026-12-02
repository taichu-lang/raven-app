import { Chip, useThemeColor } from "heroui-native";
import { Hammer, X } from "lucide-react-native";
import { TextInput, View } from "react-native";
import { useChatComposer } from "./chat-composer";

/** Line height of the input in px; max height is `maxRows * LINE_HEIGHT`. */
const LINE_HEIGHT = 26;
const MAX_ROWS = 4;

/**
 * The input area of ChatComposer: selected skills as a removable chips row above a multiline,
 * auto-growing TextInput (grows up to MAX_ROWS lines, then scrolls internally).
 * No return-key submit on mobile — multiline newline wins; sending is via the footer button.
 */
export function ChatComposerInput() {
  const { text, setText, skills, removeSkill, disabled, placeholder } =
    useChatComposer();
  const [fieldPlaceholder, warningSoftForeground] = useThemeColor([
    "field-placeholder",
    "warning-soft-foreground",
  ]);

  return (
    <View>
      {skills.length > 0 && (
        <View className="flex-row flex-wrap gap-1.5 px-1 pb-1.5">
          {skills.map((skill) => (
            <Chip
              key={skill.name}
              size="sm"
              color="warning"
              variant="soft"
              onPress={() => removeSkill(skill.name)}
              className="flex-row items-center gap-1"
            >
              <Hammer size={12} color={warningSoftForeground} />
              <Chip.Label>{skill.name}</Chip.Label>
              <X size={12} color={warningSoftForeground} />
            </Chip>
          ))}
        </View>
      )}
      <TextInput
        multiline
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        editable={!disabled}
        placeholderTextColor={fieldPlaceholder}
        style={{ maxHeight: MAX_ROWS * LINE_HEIGHT, lineHeight: LINE_HEIGHT }}
        className="w-full px-3 text-base text-foreground"
      />
    </View>
  );
}
