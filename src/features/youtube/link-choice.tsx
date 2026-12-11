// Asks whether to add the single video or the whole playlist.
import { Card, Txt, Button } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function LinkChoice({ youtube }: { youtube: YouTubeState }) {
  const { choiceUrl, preview } = youtube;
  return choiceUrl ? (
    <Card>
      <Txt>Which part of this link would you like to add?</Txt>
      <Button onPress={() => void preview(choiceUrl, "video")}>
        Preview single video
      </Button>
      <Button
        variant="soft"
        onPress={() => void preview(choiceUrl, "playlist")}
      >
        Preview whole playlist
      </Button>
    </Card>
  ) : null;
}
