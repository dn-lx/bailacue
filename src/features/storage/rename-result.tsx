// Progress and results of renaming the videos in one folder.
import { Card, Txt, Button } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type CloudFolder } from "../../core/types";
import { type StorageState } from "./use-storage";

export function RenameResult({
  storage,
  source,
}: {
  storage: StorageState;
  source: CloudFolder;
}) {
  const t = useTheme();
  const {
    busy,
    renameProgress,
    pausing,
    setPausing,
    renameController,
    run,
    previewNames,
  } = storage;
  const result =
    renameProgress?.sourceId === source.id
      ? renameProgress.progress
      : source.renameResult;
  if (!result) return null;
  return (
    <Card>
      <Txt weight="bold">
        {result.phase === "scanning"
          ? "Checking source…"
          : result.phase === "renaming"
            ? "Renaming videos…"
            : result.phase === "paused"
              ? "Renaming paused"
              : "Rename results"}
      </Txt>
      <Txt>
        {result.processed} / {result.total} checked · {result.renamed} renamed ·{" "}
        {result.alreadyNamed} already numbered
      </Txt>
      {result.pending ? (
        <Txt size={13}>
          {result.pending} unfinished uploads kept at their saved names. Resume
          them before retrying.
        </Txt>
      ) : null}
      {result.failures.map((failure, index) => (
        <Txt key={`${failure.fileId}-${index}`} size={13} color={t.primary}>
          {failure.fileName}: {failure.message}
        </Txt>
      ))}
      {busy === `rename-${source.id}` ? (
        <Button
          variant="soft"
          disabled={pausing}
          onPress={() => {
            setPausing(true);
            renameController.current?.abort();
          }}
        >
          {pausing
            ? "Pausing after current video…"
            : "Pause after current video"}
        </Button>
      ) : null}
      {result.phase === "paused" || result.failures.length || result.pending ? (
        <Button
          variant="soft"
          disabled={!!busy}
          onPress={() =>
            run(`preview-${source.id}`, () => previewNames(source))
          }
        >
          Review remaining renames
        </Button>
      ) : null}
    </Card>
  );
}
