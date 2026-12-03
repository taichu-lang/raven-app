import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useCatalogStore } from "@/store/catalog-store";
import { Select, useThemeColor } from "heroui-native";
import { HammerIcon, PlusIcon } from "lucide-react-native";
import { useEffect } from "react";
import { Text, View } from "react-native";
import { KeyboardController } from "react-native-keyboard-controller";
import { useChatComposer } from "./chat-composer";

/**
 * Skills picker for the composer footer (web reference: base-ui/core/chat/ActionSelector.tsx),
 * fed by GET /api/v1/skills: a "+" trigger opening a multi-select bottom sheet. Selected skills
 * show up as removable chips in the input area.
 */
export function SkillSelect() {
  const { skills, setSkills } = useChatComposer();
  const { skills: catalog, skillsState, loadSkills } = useCatalogStore();
  const muted = useThemeColor("muted");

  useEffect(() => {
    void loadSkills();
  }, [loadSkills]);

  if (catalog.length === 0) {
    return null;
  }

  return (
    <Select
      presentation="bottom-sheet"
      selectionMode="multiple"
      // Keyboard↔panel swap: opening the sheet retracts the keyboard — the two never stack,
      // otherwise the keyboard ends up covering the sheet.
      onOpenChange={(open) => {
        if (open) {
          KeyboardController.dismiss();
          void loadSkills(skillsState === "error");
        }
      }}
      value={skills.map((s) => ({ value: s.name, label: s.name }))}
      onValueChange={(options) =>
        setSkills(
          options.flatMap((option) => {
            const skill = option && catalog.find((s) => s.name === option.value);
            return skill ? [skill] : [];
          }),
        )
      }
    >
      <Select.Trigger
        variant="unstyled"
        className="rounded-full p-2"
        accessibilityLabel="Add skills"
      >
        <PlusIcon size={20} color={muted} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content
          presentation="bottom-sheet"
          snapPoints={["50%", "85%"]}
          enableDynamicSizing={false}
          enableOverDrag={false}
          contentContainerClassName="h-full"
        >
          <View className="flex-row items-center justify-between px-1 pb-2">
            <View className="flex-row items-center gap-2">
              <HammerIcon size={16} color={muted} />
              <Text className="text-base font-semibold text-foreground">
                Skills
              </Text>
            </View>
            <Select.Close />
          </View>
          <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 32 }}>
            {catalog.map((skill) => (
              <Select.Item
                key={skill.name}
                value={skill.name}
                label={skill.name}
                closeOnPress={false}
              >
                <View className="flex-1">
                  <Select.ItemLabel />
                  <Select.ItemDescription numberOfLines={2}>
                    {skill.description}
                  </Select.ItemDescription>
                </View>
                <Select.ItemIndicator />
              </Select.Item>
            ))}
          </BottomSheetScrollView>
        </Select.Content>
      </Select.Portal>
    </Select>
  );
}
