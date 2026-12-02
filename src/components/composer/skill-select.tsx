import { SKILLS } from "@/lib/chat-config";
import { Select, useThemeColor } from "heroui-native";
import { HammerIcon, PlusIcon } from "lucide-react-native";
import { Text, View } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";
import { useChatComposer } from "./chat-composer";

/**
 * Skills picker for the composer footer: a "+" trigger opening a multi-select bottom sheet.
 * Selected skills show up as removable chips in the input area.
 */
export function SkillSelect() {
  const { skills, setSkills } = useChatComposer();
  const muted = useThemeColor("muted");

  if (SKILLS.length === 0) {
    return null;
  }

  return (
    <Select
      presentation="bottom-sheet"
      selectionMode="multiple"
      // Keyboard↔panel swap: opening the sheet retracts the keyboard — the two never stack,
      // otherwise the keyboard ends up covering the sheet.
      onOpenChange={(open) => open && KeyboardController.dismiss()}
      value={skills.map((s) => ({ value: s.name, label: s.name }))}
      onValueChange={(options) =>
        setSkills(
          options.flatMap((option) => {
            const skill = option && SKILLS.find((s) => s.name === option.value);
            return skill ? [skill] : [];
          }),
        )
      }
    >
      <Select.Trigger variant="unstyled" className="rounded-full p-2">
        <PlusIcon size={20} color={muted} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation="bottom-sheet" snapPoints={["45%"]}>
          <View className="flex-row items-center justify-between px-4 pb-2">
            <View className="flex-row items-center gap-2">
              <HammerIcon size={16} color={muted} />
              <Text className="text-base font-semibold text-foreground">
                Skills
              </Text>
            </View>
            <Select.Close />
          </View>
          {SKILLS.map((skill) => (
            <Select.Item
              key={skill.name}
              value={skill.name}
              label={skill.name}
              closeOnPress={false}
            >
              <Select.ItemLabel />
              <Select.ItemIndicator />
              <Select.ItemDescription numberOfLines={2}>
                {skill.description}
              </Select.ItemDescription>
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  );
}
