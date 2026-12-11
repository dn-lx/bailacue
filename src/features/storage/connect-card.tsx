// Buttons to connect a Google Drive or Dropbox account.
import { Card, Txt, Button, Badge, Row } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type StorageState } from "./use-storage";

export function ConnectCard({ storage }: { storage: StorageState }) {
  const t = useTheme();
  const { busy, connect } = storage;
  return (
    <Card>
      <Badge tone="accent">YOUR ACCOUNTS · YOUR FOLDERS</Badge>
      <Txt size={23} weight="display">
        Connect a video home
      </Txt>
      <Txt color={t.muted}>
        Sign in to your own Google or Dropbox account. BailaCue lists videos
        directly inside the folders you choose. Videos start online; download
        only the ones you want on your phone.
      </Txt>
      <Row style={{ flexWrap: "wrap" }}>
        <Button
          icon="folder"
          loading={busy === "google-drive"}
          disabled={!!busy}
          onPress={() => connect("google-drive", true)}
        >
          Connect Google Drive
        </Button>
        <Button
          variant="soft"
          loading={busy === "dropbox"}
          disabled={!!busy}
          onPress={() => connect("dropbox")}
        >
          Connect Dropbox
        </Button>
      </Row>
      <Txt size={12} color={t.muted}>
        You can also use Add video → Choose a video to import from Drive,
        Dropbox or another provider available in your phone’s Files picker.
      </Txt>
    </Card>
  );
}
