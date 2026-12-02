import { MODELS } from "@/lib/chat-config";
import { useSettingsStore } from "@/store/settings-store";
import { Select, useThemeColor } from "heroui-native";
import { ChevronDown } from "lucide-react-native";
import { KeyboardController } from "react-native-keyboard-controller";

/**
 * Model picker for the composer footer. Bottom-sheet presentation (Select.Content's presentation
 * must match the root's — the library throws otherwise).
 */
export function ModelSelect() {
  const { model, setModel } = useSettingsStore();
  const foreground = useThemeColor("foreground");
  const selected = MODELS.find((m) => m.id === model);

  return (
    <Select
      presentation="bottom-sheet"
      // Keyboard↔panel swap: opening the sheet retracts the keyboard — the two never stack,
      // otherwise the keyboard ends up covering the sheet.
      onOpenChange={(open) => open && KeyboardController.dismiss()}
      value={{ value: model, label: selected?.name ?? model }}
      onValueChange={(option) => option && setModel(option.value)}
    >
      <Select.Trigger
        variant="unstyled"
        className="flex-row items-center gap-1 rounded-full bg-default px-3 py-1.5"
      >
        <Select.Value placeholder="Model" className="text-sm text-foreground" />
        <ChevronDown size={14} color={foreground} />
      </Select.Trigger>
      <Select.Portal>
        <Select.Overlay />
        <Select.Content presentation="bottom-sheet" snapPoints={["45%"]}>
          {MODELS.map((m) => (
            <Select.Item key={m.id} value={m.id} label={m.name}>
              <Select.ItemLabel />
              <Select.ItemIndicator />
              <Select.ItemDescription>{m.provider}</Select.ItemDescription>
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Portal>
    </Select>
  );
}
