// Preview of the new numbered filenames, before anything is renamed.
import { Card, Txt, Button } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type CloudFolder } from "../../core/types";
import { type StorageState } from "./use-storage";

export function RenamePreview({
  storage,
  source,
}: {
  storage: StorageState;
  source: CloudFolder;
}) {
  const t = useTheme();
  const { busy, renamePreview, setRenamePreview, run, applyNames } = storage;
  return renamePreview?.sourceId === source.id ? (
    <Card>
      <Txt weight="bold">Preview numbered filenames</Txt>
      <Txt>
        {renamePreview.changes} of {renamePreview.items.length} cloud filenames
        will change in {source.name}.
      </Txt>
      <Txt size={12} color={t.muted}>
        The video extension is kept. Matching BailaCue phone copies will be
        renamed too. Labels, ratings and notes stay attached. Newly discovered
        files after this preview wait for your next rename action.
      </Txt>
      {renamePreview.items
        .filter((item) => item.from !== item.to)
        .slice(0, 3)
        .map((item) => (
          <Txt key={item.fileId} size={13}>
            {item.from} → {item.to}
          </Txt>
        ))}
      <Button
        disabled={!!busy}
        onPress={() => run(`rename-${source.id}`, applyNames)}
      >
        Apply numbered filenames
      </Button>
      <Button
        variant="ghost"
        disabled={!!busy}
        onPress={() => setRenamePreview(undefined)}
      >
        Keep current filenames
      </Button>
    </Card>
  ) : null;
}
