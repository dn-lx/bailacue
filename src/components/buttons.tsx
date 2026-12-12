// Buttons, filter chips and badges.
import { MotionPressable } from "./motion";
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  View,
  type ViewStyle,
} from "react-native";
import { radius, shadow, useTheme } from "./theme";
import { IconName, Icon } from "./icon";
import { Txt } from "./txt";

export function Button({
  children,
  onPress,
  icon,
  variant = "primary",
  disabled = false,
  loading = false,
  style,
  testID,
}: React.PropsWithChildren<{
  onPress: () => void;
  icon?: IconName;
  variant?: "primary" | "soft" | "ghost" | "accent";
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  testID?: string;
}>) {
  const t = useTheme();
  const bg =
    variant === "primary"
      ? t.primary
      : variant === "accent"
        ? t.accent
        : variant === "soft"
          ? t.soft
          : "transparent";
  const color =
    variant === "primary"
      ? t.onPrimary
      : variant === "accent"
        ? t.onAccent
        : t.ink;
  return (
    <MotionPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 50,
          maxWidth: "100%",
          flexShrink: 1,
          paddingHorizontal: 22,
          paddingVertical: 12,
          borderRadius: radius.pill,
          backgroundColor: bg,
          ...(variant === "primary" && !disabled ? shadow(t.dark) : null),
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 9,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : icon ? (
        <Icon name={icon} color={color} size={20} />
      ) : null}
      <Txt
        weight="bold"
        color={color}
        style={{ textAlign: "center", flexShrink: 1 }}
      >
        {children}
      </Txt>
    </MotionPressable>
  );
}

export function Chip({
  children,
  selected = false,
  onPress,
}: React.PropsWithChildren<{ selected?: boolean; onPress?: () => void }>) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 44,
        maxWidth: "100%",
        justifyContent: "center",
        paddingHorizontal: 15,
        paddingVertical: 11,
        borderRadius: radius.pill,
        backgroundColor: selected ? t.primary : t.soft,
        borderWidth: 1,
        borderColor: selected ? t.primary : t.border,
      }}
    >
      <Txt size={13} weight="medium" color={selected ? t.onPrimary : t.ink}>
        {children}
      </Txt>
    </Pressable>
  );
}

export function Badge({
  children,
  tone = "primary",
}: React.PropsWithChildren<{ tone?: "primary" | "accent" | "soft" }>) {
  const t = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        borderRadius: radius.pill,
        paddingHorizontal: 11,
        paddingVertical: 5,
        backgroundColor:
          tone === "soft"
            ? t.soft
            : tone === "primary"
              ? t.brandBlue
              : t.accent,
      }}
    >
      <Txt
        size={10}
        weight="bold"
        color={
          tone === "soft" ? t.ink : tone === "primary" ? t.onBrand : t.onAccent
        }
        style={{ letterSpacing: 1.2 }}
      >
        {children}
      </Txt>
    </View>
  );
}
