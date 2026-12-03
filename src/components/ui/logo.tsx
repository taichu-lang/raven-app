// Ported from raven-ai base-ui/core/ui/Logo.tsx; the web <svg> becomes react-native-svg, and
// `currentColor` comes from the theme's background-inverse (the web's text-background-inverse).

import { useThemeColor } from "heroui-native";
import { Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

export function LogoIcon({ size = 20 }: { size?: number }) {
  const color = useThemeColor("background-inverse");
  return (
    <Svg
      viewBox="0 0 290 322"
      width={size}
      height={size}
      accessibilityRole="image"
      accessibilityLabel="Raven"
    >
      <Path
        d="M 0 0 L 0 73 L 14 64 L 33 58 L 73 58 L 97 64 L 117 73 L 152 73 L 191 80 L 217 91 L 227 98 L 239 111 L 239 113 L 233 117 L 208 125 L 191 128 L 141 129 L 127 132 L 117 139 L 100 168 L 81 208 L 35 321 L 77 321 L 114 224 L 148 225 L 200 321 L 288 321 L 232 222 L 233 219 L 252 212 L 268 198 L 276 184 L 282 164 L 284 149 L 284 75 L 277 44 L 266 25 L 255 15 L 240 7 L 222 2 L 205 0 Z"
        fill={color}
      />
      <Circle cx="78.5" cy="83.5" r="12.5" fill={color} />
    </Svg>
  );
}

/** The "R" mark followed by "aven", read as one word. */
export function Logo() {
  return (
    // items-end approximates the web's baseline alignment: RN cannot baseline-align an Svg.
    <View className="flex-row items-end">
      <LogoIcon />
      <Text className="text-lg font-semibold leading-none text-foreground">aven</Text>
    </View>
  );
}
