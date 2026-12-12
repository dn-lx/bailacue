// Lists the saved recovery points on this phone.
import { Button, Card, Txt } from "../ui";
import { type BackupEnvelope } from "../../core/backups";
import { metadataSnapshot } from "../../core/sync";
import { makeBackup } from "../../services/backup";
import type { Checkpoint } from "../../services/local/types";
import type { LocalRepository } from "../../services/local/types";
import type { Dispatch, SetStateAction } from "react";

export function RecentRecoveryPoints({
  points,
  busy,
  run,
  repository,
  profileId,
  setPreview,
  setMode,
}: {
  points: Checkpoint[];
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  repository: LocalRepository | null;
  profileId: string;
  setPreview: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setMode: Dispatch<SetStateAction<"missing" | "backup">>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        Recent phone recovery points
      </Txt>
      {points.map((point) => (
        <Button
          key={point.id}
          variant="soft"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              if (!repository) return;
              const saved = await repository.readCheckpoint(
                profileId,
                point.id,
              );
              const b = await makeBackup(saved);
              setPreview({ ...b, library: metadataSnapshot(saved) });
              setMode("backup");
            })
          }
        >
          {point.name} · {new Date(point.createdAt).toLocaleString()}
        </Button>
      ))}
    </Card>
  );
}
