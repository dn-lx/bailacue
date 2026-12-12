import { Entrance } from "./motion";
import React from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { radius, shadow, useTheme } from "./theme";
import { Icon } from "./icon";
export function Mark({
  size = 44,
  onDark = false,
}: {
  size?: number;
  onDark?: boolean;
}) {
  const t = useTheme();
  return (
    <Image
      source={
        t.dark || onDark
          ? require("../../assets/brand/symbol-color-dark-transparent.png")
          : require("../../assets/brand/symbol-color-transparent.png")
      }
      accessible={false}
      style={{ width: size, height: size }}
    />
  );
}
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
export function Row({
  children,
  style,
}: React.PropsWithChildren<{ style?: ViewStyle }>) {
  return (
    <View
      style={[
        {
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
          minWidth: 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Card({
  children,
  style,
}: React.PropsWithChildren<{ style?: ViewStyle }>) {
  const t = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: t.surface,
          minWidth: 0,
          maxWidth: "100%",
          borderRadius: radius.lg,
          padding: 20,
          borderWidth: 1,
          borderColor: t.border,
          gap: 12,
          ...shadow(t.dark),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: 7, flexGrow: 1 }}>
      <Txt size={13} weight="bold">
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            minHeight: 52,
            borderWidth: focused ? 2 : 1,
            borderColor: focused ? t.primary : t.border,
            borderRadius: radius.md,
            padding: 14,
            color: t.ink,
            fontSize: 15,
            fontFamily: "DMSans_400Regular",
            backgroundColor: t.surface,
          },
          props.multiline && { minHeight: 95, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Screen({
  children,
  title,
  subtitle,
  action,
  scrollEnabled = true,
}: React.PropsWithChildren<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  scrollEnabled?: boolean;
}>) {
  const t = useTheme();
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: t.background }}
    >
      <ScrollView
        scrollEnabled={scrollEnabled}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 48,
          gap: 22,
          width: "100%",
          maxWidth: 850,
          alignSelf: "center",
        }}
      >
        <Entrance>
          <Row
            style={{
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Txt
                size={32}
                weight="display"
                style={{ letterSpacing: -0.6, lineHeight: 38 }}
              >
                {title}
              </Txt>
              {subtitle ? <Txt color={t.muted}>{subtitle}</Txt> : null}
            </View>
            {action}
          </Row>
        </Entrance>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Card style={{ alignItems: "center", paddingVertical: 36 }}>
      <View
        style={{
          backgroundColor: t.soft,
          padding: 18,
          borderRadius: radius.pill,
        }}
      >
        <Icon name="play" size={28} />
      </View>
      <Txt size={22} weight="display">
        {title}
      </Txt>
      <Txt color={t.muted} style={{ textAlign: "center", maxWidth: 360 }}>
        {body}
      </Txt>
      {action}
    </Card>
  );
}
export const layout = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  section: { gap: 12 },
});

// The UI kit is imported from this one file; the parts live in their own files.
export { Icon, type IconName } from "./icon";
export { Button, Chip, Badge } from "./buttons";
