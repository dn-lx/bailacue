// Optional YouTube Data API key, kept on this device only.
import { Card, Txt, Button, Field } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function ApiKeyCard({ youtube }: { youtube: YouTubeState }) {
  const { update, setMessage, key, setKey } = youtube;
  return (
    <Card>
      <Txt weight="bold">Advanced setup · YouTube Data API</Txt>
      <Field
        label="YouTube Data API key (optional)"
        value={key}
        onChangeText={setKey}
        autoCapitalize="none"
        secureTextEntry
      />
      <Txt size={12}>
        A key enables full playlist pagination. It is stored only on this device
        and excluded from account sync. Restrict its API access to YouTube Data
        API v3 in Google Cloud. A key is not needed to preview or play a video.
      </Txt>
      <Button
        variant="soft"
        onPress={() => {
          update((l) => ({ ...l, youtubeSettings: { apiKey: key.trim() } }));
          setMessage("YouTube setup saved on this device.");
        }}
      >
        Save YouTube setup
      </Button>
    </Card>
  );
}
