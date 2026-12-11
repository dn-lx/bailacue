// Where the link is pasted, and the dance and labels for new videos.
import { Card, Txt, Button, Field } from "../../components/ui";
import { DancePicker } from "../../components/dance-picker";
import { LabelPicker } from "../../components/label-picker";
import { libraryLabels } from "../../core/labels";
import { type YouTubeState } from "./use-youtube-import";

export function LinkForm({ youtube }: { youtube: YouTubeState }) {
  const {
    library,
    url,
    setUrl,
    link,
    items,
    selected,
    complete,
    saving,
    playbackError,
    style,
    setStyle,
    labels,
    setLabels,
    busy,
    waiting,
    preview,
    save,
  } = youtube;
  return (
    <Card>
      <Field
        label="YouTube video or public playlist URL"
        placeholder="https://www.youtube.com/playlist?list=…"
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
      />
      <Button disabled={busy} onPress={() => void preview()}>
        Preview link
      </Button>
      {link ? (
        <>
          <DancePicker value={style} onChange={setStyle} />
          <LabelPicker
            value={labels}
            options={libraryLabels(library)}
            onChange={setLabels}
          />
          <Txt size={12}>
            {busy
              ? "Reading video details…"
              : waiting
                ? "Waiting for playlist contents…"
                : !items.length
                  ? "No videos ready to add. Retry discovery or configure the Data API key below."
                  : complete
                    ? "Complete playlist read. Choose the lessons to add."
                    : "Limited player list: existing playlist memberships will be kept. Use a Data API key to read all pages."}
          </Txt>
          {playbackError ? (
            <Txt size={12}>
              Preview: {playbackError} You can still add any loaded videos.
            </Txt>
          ) : null}
          <Button
            disabled={!selected.length || busy}
            onPress={() => void save()}
          >
            {saving
              ? "Saving to Library…"
              : busy
                ? "Reading video details…"
                : "Add selected videos"}
          </Button>
        </>
      ) : null}
      <Txt size={12}>
        YouTube videos stay online. Downloads, trimming, exporting, cloud
        uploads and source renaming apply to your own files only.
      </Txt>
    </Card>
  );
}
