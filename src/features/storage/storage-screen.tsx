// "Storage" screen: connect Google Drive or Dropbox, add folders, refresh them,
// rename files and disconnect. Opened from Settings.
import { router } from "expo-router";
import { Screen, Txt, Button } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { ConnectCard } from "./connect-card";
import { StorageError } from "./storage-error";
import { AccountCard } from "./account-card";
import { FolderForm } from "./folder-form";
import { SourceCard } from "./source-card";
import { DownloadSettings } from "./download-settings";
import { AppSetupCard } from "./app-setup-card";
import { useStorage } from "./use-storage";

export default function Storage() {
  const storage = useStorage();
  const t = useTheme();
  const { library } = storage;
  return (
    <Screen
      title="Your video homes"
      subtitle="Choose your accounts. Keep your videos where you want them."
      action={
        <Button variant="ghost" onPress={() => router.back()}>
          Done
        </Button>
      }
    >
      <ConnectCard storage={storage} />
      <StorageError storage={storage} />
      {library.connections.map((connection) => (
        <AccountCard
          key={connection.id}
          storage={storage}
          connection={connection}
        />
      ))}
      <FolderForm storage={storage} />
      {library.sources.length ? (
        <Txt size={13} color={t.muted}>
          New files added outside BailaCue are discovered when you reopen the
          app, then every five minutes while it is active. Use Refresh videos to
          check now. Use Rename existing videos to choose numbered filenames.
        </Txt>
      ) : null}
      {library.sources.map((source) => (
        <SourceCard key={source.id} storage={storage} source={source} />
      ))}
      <DownloadSettings storage={storage} />
      <AppSetupCard storage={storage} />
    </Screen>
  );
}
