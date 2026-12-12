// Storage and account links.
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, Txt, Badge } from "../ui";
import type { Library } from "../../core/types";

export function StorageAccountsSection({
  t,
  library,
}: {
  t:
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      }
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      };
  library: Library;
}) {
  return (
    <Card>
      <Button variant="soft" onPress={() => router.push("/labels")}>
        Manage labels
      </Button>
      <Badge tone="soft">STORAGE & ACCOUNTS</Badge>
      <Txt size={21} weight="display">
        Connected when you’re ready
      </Txt>
      <Txt color={t.muted}>
        Connect your own Drive or Dropbox folders. Stream online or keep
        selected videos on your phone.
      </Txt>
      <Button variant="soft" onPress={() => router.push("/backups")}>
        Backups & recovery
      </Button>
      <Button variant="ghost" onPress={() => router.push("/sharing")}>
        Share provider folders
      </Button>
      {library.sources.map((source) => (
        <View
          key={source.id}
          style={{
            gap: 5,
            padding: 14,
            borderWidth: 1,
            borderColor: t.border,
            borderRadius: 16,
          }}
        >
          <Txt weight="bold">{source.name}</Txt>
          <Txt size={13} color={t.muted}>
            {source.provider === "dropbox" ? "Dropbox" : "Google Drive"} ·{" "}
            {
              library.videos.filter((v) =>
                v.remote?.sourceIds.includes(source.id),
              ).length
            }{" "}
            videos
          </Txt>
          <Txt size={12} color={t.muted}>
            {
              library.connections.find((c) => c.id === source.connectionId)
                ?.email
            }
          </Txt>
          {source.error ? <Txt size={12}>{source.error}</Txt> : null}
        </View>
      ))}
      <Button variant="soft" onPress={() => router.push("/youtube")}>
        Manage YouTube playlists
      </Button>
      <Button icon="folder" onPress={() => router.push("/storage")}>
        Manage video storage
      </Button>
      <Txt size={13} color={t.muted}>
        {library.sources.length} folders ·{" "}
        {library.videos.filter((v) => v.offlineUri).length} phone downloads
      </Txt>
    </Card>
  );
}
