import { useColorScheme } from "react-native";
import { useLibrary } from "../services/store";
export const palettes = {
  light: {
    background: "#F3F6FB",
    surface: "#FFFFFF",
    soft: "#E9EFFA",
    ink: "#080D18",
    muted: "#54647B",
    border: "#DCE4F0",
    primary: "#145BE0",
    onPrimary: "#FFFFFF",
    brandBlue: "#1465FF",
    brandBlack: "#080D18",
    onBrand: "#FFFFFF",
    accent: "#C7DCFF",
    onAccent: "#081A38",
    heroStart: "#123570",
    heroMuted: "#CCD9EF",
    videoSalsa: "#17448C",
    videoBachata: "#152846",
  },
  dark: {
    background: "#080D18",
    surface: "#121B2B",
    soft: "#1D2B42",
    ink: "#F7F9FF",
    muted: "#B5C3D9",
    border: "#26354D",
    primary: "#8AB6FF",
    onPrimary: "#080D18",
    brandBlue: "#1465FF",
    brandBlack: "#080D18",
    onBrand: "#FFFFFF",
    accent: "#C7DCFF",
    onAccent: "#081A38",
    heroStart: "#123570",
    heroMuted: "#CCD9EF",
    videoSalsa: "#17448C",
    videoBachata: "#152846",
  },
};
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export function shadow(dark: boolean, level: 1 | 2 = 1) {
  return {
    shadowColor: dark ? "#000000" : "#0B2A66",
    shadowOpacity: dark ? 0.35 : level === 1 ? 0.07 : 0.14,
    shadowRadius: level === 1 ? 14 : 22,
    shadowOffset: { width: 0, height: level === 1 ? 4 : 10 },
    elevation: level === 1 ? 2 : 6,
  } as const;
}
export function useTheme() {
  const system = useColorScheme();
  const { library } = useLibrary();
  const mode =
    library.preferences.theme === "system"
      ? (system ?? "light")
      : library.preferences.theme;
  return { ...palettes[mode], dark: mode === "dark" };
}
export type Theme = ReturnType<typeof useTheme>;
