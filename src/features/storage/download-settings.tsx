// Wi-Fi only switch and how much space the phone copies use.
import { Switch } from "react-native";
import { Card, Txt, Row } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type StorageState } from "./use-storage";

export function DownloadSettings({ storage }: { storage: StorageState }) {
  const t = useTheme();
  const { library, update } = storage;
  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt weight="bold" style={{ flex: 1 }}>
          Download only on Wi-Fi
        </Txt>
        <Switch
          accessibilityLabel="Download only on Wi-Fi"
          value={library.cloudSettings.wifiOnly}
          onValueChange={(wifiOnly) =>
            update((l) => ({
              ...l,
              cloudSettings: { ...l.cloudSettings, wifiOnly },
            }))
          }
        />
      </Row>
      <Txt color={t.muted}>
        {library.videos.filter((v) => !!v.offlineUri).length} phone downloads ·{" "}
        {(
          library.videos
            .filter((v) => v.offlineUri || v.source === "device")
            .reduce((n, v) => n + v.size, 0) / 1048576
        ).toFixed(1)}{" "}
        MB in BailaCue
      </Txt>
      <Txt size={12} color={t.muted}>
        Streaming needs an internet connection. Downloaded copies cannot be
        remotely revoked while offline. Disconnecting removes BailaCue’s copies;
        files already saved to Photos or shared elsewhere stay there.
      </Txt>
    </Card>
  );
}
