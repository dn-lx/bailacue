// Player preview of the pasted link before anything is added.
import { Linking } from "react-native";
import { Card, Txt, Button, Field } from "../../components/ui";
import YouTubeEmbed from "../../components/youtube-embed";
import { VideoPicker } from "./video-picker";
import { type YouTubeState } from "./use-youtube-import";

export function PreviewCard({ youtube }: { youtube: YouTubeState }) {
  const {
    previewPlaying,
    setPreviewPlaying,
    url,
    link,
    attempt,
    setPlaybackError,
    title,
    setTitle,
    busy,
    preview,
    fromPlayer,
  } = youtube;
  return link ? (
    <Card>
      <Txt size={23} weight="display">
        Preview before adding
      </Txt>
      <YouTubeEmbed
        key={`${link.kind}:${link.id}:${attempt}`}
        videoId={link.kind === "video" ? link.id : undefined}
        playlistId={link.kind === "playlist" ? link.id : undefined}
        playing={previewPlaying}
        onPlaylist={(ids) => void fromPlayer(ids)}
        onState={(state) => {
          if (state.phase === "playing") setPreviewPlaying(true);
          if (state.phase === "paused" || state.phase === "ended")
            setPreviewPlaying(false);
          if (state.phase === "error")
            setPlaybackError(state.error ?? "YouTube playback is unavailable.");
        }}
      />
      <Button
        variant="soft"
        onPress={() =>
          void Linking.openURL(
            link.kind === "playlist"
              ? `https://www.youtube.com/playlist?list=${link.id}`
              : `https://www.youtube.com/watch?v=${link.id}`,
          )
        }
      >
        Open in YouTube
      </Button>
      {link.kind === "playlist" ? (
        <Field label="Library name" value={title} onChangeText={setTitle} />
      ) : (
        <Txt weight="bold">{title}</Txt>
      )}
      {link.kind === "playlist" && !busy ? (
        <Button variant="soft" onPress={() => void preview(url, "playlist")}>
          Retry playlist discovery
        </Button>
      ) : null}
      <VideoPicker youtube={youtube} />
    </Card>
  ) : null;
}
