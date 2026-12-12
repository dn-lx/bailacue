// Shows what a recovery would restore and asks to confirm.
import { Button, Card, Chip, Txt, layout } from "../ui";
import { View } from "react-native";
import { mergeBackup, type BackupEnvelope } from "../../core/backups";
import type { Checkpoint } from "../../services/local/types";
import type { Dispatch, SetStateAction } from "react";
import type { LocalRepository } from "../../services/local/types";
import type { Library } from "../../core/types";

export function ReviewRecovery({
  preview,
  mode,
  setMode,
  busy,
  run,
  repository,
  profileId,
  getLibrary,
  commit,
  setPreview,
  setNotice,
  setPoints,
}: {
  preview: BackupEnvelope;
  mode: "missing" | "backup";
  setMode: Dispatch<SetStateAction<"missing" | "backup">>;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  repository: LocalRepository | null;
  profileId: string;
  getLibrary: () => Library;
  commit: (action: (l: Library) => Library) => Promise<Library>;
  setPreview: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setPoints: Dispatch<SetStateAction<Checkpoint[]>>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        Review recovery
      </Txt>
      <Txt>
        {preview.library.videos.length} videos ·{" "}
        {preview.library.labels?.length ?? 0} labels ·{" "}
        {preview.library.playlists.length} collections
      </Txt>
      <Txt>
        Saved {new Date(preview.createdAt).toLocaleString()}. Phone copies are
        preserved. Cloud accounts may need reconnecting; local video files need
        to be present on this phone.
      </Txt>
      <View style={layout.wrap}>
        <Chip selected={mode === "missing"} onPress={() => setMode("missing")}>
          Add missing items
        </Chip>
        <Chip selected={mode === "backup"} onPress={() => setMode("backup")}>
          Use backup’s matching metadata
        </Chip>
      </View>
      <Button
        disabled={busy}
        onPress={() =>
          void run(async () => {
            if (!repository) return;
            await repository.checkpoint(
              profileId,
              "Before recovery",
              getLibrary(),
            );
            await commit((l) => mergeBackup(preview.library, l, mode));
            setPreview(undefined);
            setNotice(
              "Recovery saved on this phone. Your previous library is kept as a recovery point.",
            );
            setPoints(await repository.checkpoints(profileId));
          })
        }
      >
        Confirm recovery
      </Button>
      <Button variant="ghost" onPress={() => setPreview(undefined)}>
        Cancel recovery
      </Button>
    </Card>
  );
}
