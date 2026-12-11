// "YouTube library" screen: add public videos and playlists to the library.
import { router } from "expo-router";
import { Screen, Button } from "../../components/ui";
import { Suggestions } from "./suggestions";
import { LinkForm } from "./link-form";
import { LinkChoice } from "./link-choice";
import { SavedCard } from "./saved-card";
import { PreviewCard } from "./preview-card";
import { ImportStatus } from "./import-status";
import { PlaylistsCard } from "./playlists-card";
import { ApiKeyCard } from "./api-key-card";
import { useYouTubeImport } from "./use-youtube-import";

export default function YouTubeSources() {
  const youtube = useYouTubeImport();
  return (
    <Screen
      title="YouTube library"
      subtitle="Public videos and playlists, alongside your own practice videos."
      action={
        <Button variant="ghost" onPress={() => router.back()}>
          Done
        </Button>
      }
    >
      <Suggestions youtube={youtube} />
      <LinkForm youtube={youtube} />
      <LinkChoice youtube={youtube} />
      <SavedCard youtube={youtube} />
      <PreviewCard youtube={youtube} />
      <ImportStatus youtube={youtube} />
      <PlaylistsCard youtube={youtube} />
      <ApiKeyCard youtube={youtube} />
    </Screen>
  );
}
