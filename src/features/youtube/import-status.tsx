// Cancel button, progress message and error text of an import.
import { Card, Txt, Button } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function ImportStatus({ youtube }: { youtube: YouTubeState }) {
  const { cancelImport, saving, busy, message, error } = youtube;
  return (
    <>
      {busy && !saving ? (
        <Button variant="soft" onPress={cancelImport}>
          Cancel import
        </Button>
      ) : null}
      {message ? (
        <Card>
          <Txt accessibilityLiveRegion="polite">{message}</Txt>
        </Card>
      ) : null}
      {error ? (
        <Card>
          <Txt accessibilityRole="alert">{error}</Txt>
          <Txt size={12}>
            Your saved library is unchanged. Check the connection, public
            playlist visibility and YouTube Data API v3 setup, then retry. An
            invalid/restricted key or an unloaded player can prevent discovery.
          </Txt>
        </Card>
      ) : null}
    </>
  );
}
