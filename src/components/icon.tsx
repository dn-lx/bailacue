// The app icon set.
import Svg, { Path } from "react-native-svg";
import { useTheme } from "./theme";

export type IconName =
  | "sun"
  | "library"
  | "plus"
  | "practice"
  | "settings"
  | "play"
  | "back"
  | "check"
  | "loop"
  | "mirror"
  | "download"
  | "spark"
  | "camera"
  | "arrow"
  | "clock"
  | "lock"
  | "folder";

export const paths: Record<IconName, string> = {
  sun: "M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  library: "M4 4h5v16H4zM14 4h5v16h-5zM4 8h5m5 8h5",
  plus: "M12 5v14M5 12h14",
  practice: "M12 3 5 13h6l-1 8 9-12h-7z",
  settings:
    "M9 4h6l1 3 3 1 1 6-3 2-1 4h-6l-1-3-4-2V9l3-1zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  play: "m9 5 11 7-11 7z",
  back: "m14 5-7 7 7 7",
  check: "m5 12 4 4L19 6",
  loop: "M19 7H7a4 4 0 0 0 0 8h1m-3 2 3-2-3-2M5 17h12a4 4 0 0 0 0-8h-1m3-2-3 2 3 2",
  mirror: "M12 3v18M9 7l-6 5 6 5zM15 7l6 5-6 5z",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  spark: "m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3z",
  camera: "M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  clock: "M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  lock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4",
  folder: "M3 6h7l2 3h9v11H3z",
};

export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const t = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? t.ink}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={paths[name]} />
    </Svg>
  );
}
