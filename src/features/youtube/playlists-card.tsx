// Playlists already added: refresh or disconnect them.
import { View } from "react-native";
import { Card, Txt, Button, Row } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function PlaylistsCard({ youtube }: { youtube: YouTubeState }) {
  const { library, update, busy, preview } = youtube;
  return (
    <Card>
      <Txt size={23} weight="display">
        Your YouTube playlists
      </Txt>
      {(library.youtubeSources ?? []).map((s) => (
        <View key={s.id} style={{ gap: 8 }}>
          <Txt weight="bold">{s.name}</Txt>
          <Txt>
            {s.defaultStyle} · {s.videoIds.length} videos
            {s.limited ? " · limited player list" : ""} ·{" "}
            {s.lastSyncedAt
              ? new Date(s.lastSyncedAt).toLocaleDateString()
              : "Not refreshed"}
          </Txt>
          <Row>
            <Button
              variant="soft"
              disabled={busy}
              onPress={() =>
                void preview(
                  `https://www.youtube.com/playlist?list=${s.playlistId}`,
                )
              }
            >
              Refresh {s.name}
            </Button>
            <Button
              variant="ghost"
              onPress={() =>
                update((l) => ({
                  ...l,
                  youtubeSources: l.youtubeSources?.filter(
                    (x) => x.id !== s.id,
                  ),
                  videos: l.videos.map((v) =>
                    v.youtube
                      ? {
                          ...v,
                          youtube: {
                            ...v.youtube,
                            sourceIds: v.youtube.sourceIds.filter(
                              (id) => id !== s.id,
                            ),
                          },
                        }
                      : v,
                  ),
                }))
              }
            >
              Disconnect playlist
            </Button>
          </Row>
        </View>
      ))}
      <Txt size={12}>
        Refresh previews changes before saving. Disconnect keeps your videos and
        personal notes in the library.
      </Txt>
    </Card>
  );
}
