// Confirms how many videos were added.
import { router } from "expo-router";
import { Card, Txt, Button } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function SavedCard({ youtube }: { youtube: YouTubeState }) {
  const { update, saved } = youtube;
  return saved ? (
    <Card>
      <Txt weight="bold">Added {saved.count} videos to your Library</Txt>
      <Button
        onPress={() => {
          update((l) => ({
            ...l,
            libraryView: { sourceId: saved.sourceId, sort: "added-new" },
          }));
          router.push("/library");
        }}
      >
        Open Library
      </Button>
    </Card>
  ) : null;
}
