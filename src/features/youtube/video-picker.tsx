// List of the videos in a playlist, to choose which ones to add.
import { View } from "react-native";
import { Txt, Button, Row, Chip } from "../../components/ui";
import { type YouTubeState } from "./use-youtube-import";

export function VideoPicker({ youtube }: { youtube: YouTubeState }) {
  const {
    items,
    selected,
    setSelected,
    previewLimit,
    setPreviewLimit,
    busy,
    save,
  } = youtube;
  return items.length ? (
    <>
      <Row style={{ justifyContent: "center" }}>
        <Chip
          onPress={() =>
            setSelected(items.filter((i) => i.available).map((i) => i.id))
          }
        >
          Select available videos
        </Chip>
        <Chip onPress={() => setSelected([])}>Clear selection</Chip>
      </Row>
      <Txt>{selected.length} selected · playlist order is kept</Txt>
      {items.slice(0, previewLimit).map((item, index) => (
        <View key={item.id} style={{ gap: 4 }}>
          <Chip
            selected={selected.includes(item.id)}
            onPress={() =>
              item.available &&
              setSelected((ids) =>
                ids.includes(item.id)
                  ? ids.filter((id) => id !== item.id)
                  : [...ids, item.id],
              )
            }
          >
            {index + 1}. {item.title}
          </Chip>
          {item.error ? <Txt size={12}>{item.error}</Txt> : null}
        </View>
      ))}
      {previewLimit < items.length ? (
        <Button variant="soft" onPress={() => setPreviewLimit((n) => n + 50)}>
          Show next {Math.min(50, items.length - previewLimit)} lessons
        </Button>
      ) : null}
      <Button disabled={!selected.length || busy} onPress={() => void save()}>
        Add these videos
      </Button>
    </>
  ) : null;
}
