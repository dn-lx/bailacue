// Shows saved metadata that can be recovered from the spreadsheet.
import { Button, Card, Txt } from "../ui";
import { mergeBackup, type BackupEnvelope } from "../../core/backups";
import type { LocalRepository } from "../../services/local/types";
import type { Library } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function RecoverMetadata({
  recovery,
  busy,
  run,
  repository,
  profileId,
  getLibrary,
  commit,
  setRecovery,
  setNotice,
}: {
  recovery: BackupEnvelope;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  repository: LocalRepository | null;
  profileId: string;
  getLibrary: () => Library;
  commit: (action: (l: Library) => Library) => Promise<Library>;
  setRecovery: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setNotice: Dispatch<SetStateAction<string>>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        Recover saved metadata
      </Txt>
      <Txt>
        {recovery.library.videos.length} videos ·{" "}
        {recovery.library.labels?.length ?? 0} labels · saved{" "}
        {new Date(recovery.createdAt).toLocaleString()}. Matching metadata will
        use this version. Existing phone copies and current-only items are kept.
      </Txt>
      <Button
        disabled={busy}
        onPress={() =>
          void run(async () => {
            if (!repository) return;
            await repository.checkpoint(
              profileId,
              "Before spreadsheet recovery",
              getLibrary(),
            );
            await commit((l) => mergeBackup(recovery.library, l, "backup"));
            setRecovery(undefined);
            setNotice(
              "Recovery saved on your phone. The recovered metadata will sync next.",
            );
          })
        }
      >
        Confirm recovery
      </Button>
      <Button variant="ghost" onPress={() => setRecovery(undefined)}>
        Cancel
      </Button>
    </Card>
  );
}
