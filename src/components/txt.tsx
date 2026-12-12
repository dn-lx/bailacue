// The themed text used everywhere. Its own file so ui.tsx and buttons.tsx can both import it.
import React from "react";
import { Text } from "react-native";
import { useTheme } from "./theme";

export function Txt({
  children,
  size = 15,
  color,
  weight = "regular",
  style,
  ...rest
}: React.ComponentProps<typeof Text> & {
  size?: number;
  color?: string;
  weight?: "regular" | "medium" | "bold" | "display";
}) {
  const t = useTheme();
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily:
            weight === "display"
              ? "Outfit_600SemiBold"
              : weight === "bold"
                ? "DMSans_700Bold"
                : weight === "medium"
                  ? "DMSans_500Medium"
                  : "DMSans_400Regular",
          fontSize: size,
          lineHeight: size * 1.4,
          color: color ?? t.ink,
          flexShrink: 1,
          minWidth: 0,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
