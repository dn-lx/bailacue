// Explains what is saved on the device.
import { router } from "expo-router";
import { Button, Card, Txt } from "../ui";
import { type BackupEnvelope } from "../../core/backups";
import { backupFileName, makeBackup, parseBackup } from "../../services/backup";
import { exportBackupFile, pickBackupFile } from "../../services/backup-files";
import type { LocalProfile } from "../../services/local/types";
import type { Library } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function LocalBackupInfo({
  profiles,
  profileId,
  busy,
  run,
  selectProfile,
  getLibrary,
  setNotice,
  setPreview,
  setMode,
}: {
  profiles: LocalProfile[];
  profileId: string;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  selectProfile: (id: string) => Promise<void>;
  getLibrary: () => Library;
  setNotice: Dispatch<SetStateAction<string>>;
  setPreview: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setMode: Dispatch<SetStateAction<"missing" | "backup">>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        Saved on your device
      </Txt>
      <Txt>
        SQLite keeps videos’ labels, ratings, notes and settings on this phone.
        No BailaCue account is needed. A backup contains metadata; keep your
        original video files too.
      </Txt>
      {profiles.length > 1 ? (
        <>
          <Txt weight="bold">Separate recovered libraries</Txt>
          {profiles.map((p) => (
            <Button
              key={p.id}
              variant={profileId === p.id ? "primary" : "soft"}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await selectProfile(p.id);
                  router.replace("/");
                })
              }
            >
              {p.name}
            </Button>
          ))}
          <Txt>
            Old account libraries remain separate. Switching opens Today and
            does not erase any library.
          </Txt>
        </>
      ) : null}
      <Button
        disabled={busy}
        onPress={() =>
          void run(async () => {
            const b = await makeBackup(getLibrary());
            await exportBackupFile(backupFileName(b), JSON.stringify(b));
            setNotice(
              "Backup prepared. Keep it in a safe folder using your phone’s sharing options.",
            );
          })
        }
      >
        Export backup file
      </Button>
      <Button
        variant="soft"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            const raw = await pickBackupFile();
            if (raw) {
              setPreview(await parseBackup(raw));
              setMode("missing");
            }
          })
        }
      >
        Import backup file
      </Button>
      <Button variant="soft" onPress={() => router.push("/sheets")}>
        Google Sheets sync
      </Button>
      <Button variant="ghost" onPress={() => router.push("/labels")}>
        Manage labels
      </Button>
    </Card>
  );
}
