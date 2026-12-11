// Optional beginner playlists to start with.
import { View } from "react-native";
import { Card, Txt, Button } from "../../components/ui";
import { beginnerYouTube } from "../../core/youtube";
import { type YouTubeState } from "./use-youtube-import";

export function Suggestions({ youtube }: { youtube: YouTubeState }) {
  const {
    library,
    setStyle,
    setLabels,
    showSuggestions,
    setShowSuggestions,
    preview,
  } = youtube;
  return showSuggestions ? (
    <Card>
      <Txt size={23} weight="display">
        A place to begin
      </Txt>
      <Txt>
        Suggestions are optional. Preview first, add only what you like, or use
        your own links.
      </Txt>
      {beginnerYouTube
        .filter((s) => s.enabled)
        .map((s) => (
          <View key={s.id} style={{ gap: 8 }}>
            <Txt weight="bold">{s.title}</Txt>
            <Txt>
              {s.author} · {s.style} · {s.level} · Language: {s.language}
            </Txt>
            <Txt size={13}>{s.description}</Txt>
            <Button
              variant="soft"
              onPress={() => {
                setStyle(s.style);
                setLabels(["Beginner", "Tutorial"]);
                void preview(s.url);
              }}
            >
              {library.youtubeSources?.some(
                (x) => x.playlistId === s.playlistId,
              )
                ? "Already added · preview playlist"
                : "Preview beginner Bachata playlist"}
            </Button>
          </View>
        ))}
      <Button variant="ghost" onPress={() => setShowSuggestions(false)}>
        Skip suggestions
      </Button>
    </Card>
  ) : null;
}
