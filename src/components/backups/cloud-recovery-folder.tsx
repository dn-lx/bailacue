// Choose and use a cloud recovery folder.
import { router } from "expo-router";
import { Button, Card, Chip, Field, Txt, layout } from "../ui";
import { View } from "react-native";
import { type BackupEnvelope } from "../../core/backups";
import { parseFolder } from "../../core/sources";
import type { CloudFolder } from "../../core/types";
import { provider } from "../../services/cloud/provider";
import { backupFileName, makeBackup, parseBackup } from "../../services/backup";
import {
  listCloudBackups,
  readCloudBackup,
  saveCloudBackup,
  type CloudBackupFile,
} from "../../services/cloud/backup";
import type { Library, Connection } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";
import type { LocalRepository } from "../../services/local/types";

export function CloudRecoveryFolder({
  library,
  sourceId,
  setSourceId,
  setFiles,
  source,
  backupFolder,
  accountId,
  setAccountId,
  setFolders,
  folderInput,
  setFolderInput,
  busy,
  selectedAccount,
  run,
  folders,
  repository,
  profileId,
  setBackupFolder,
  setNotice,
  connection,
  getLibrary,
  files,
  setPreview,
  setMode,
}: {
  library: Library;
  sourceId: string;
  setSourceId: Dispatch<SetStateAction<string>>;
  setFiles: Dispatch<SetStateAction<CloudBackupFile[]>>;
  source: CloudFolder | undefined;
  backupFolder: CloudFolder | undefined;
  accountId: string;
  setAccountId: Dispatch<SetStateAction<string>>;
  setFolders: Dispatch<SetStateAction<{ id: string; name: string }[]>>;
  folderInput: string;
  setFolderInput: Dispatch<SetStateAction<string>>;
  busy: boolean;
  selectedAccount: Connection | undefined;
  run: (action: () => Promise<void>) => Promise<void>;
  folders: { id: string; name: string }[];
  repository: LocalRepository | null;
  profileId: string;
  setBackupFolder: Dispatch<SetStateAction<CloudFolder | undefined>>;
  setNotice: Dispatch<SetStateAction<string>>;
  connection: Connection | undefined;
  getLibrary: () => Library;
  files: CloudBackupFile[];
  setPreview: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setMode: Dispatch<SetStateAction<"missing" | "backup">>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        A recovery folder you own
      </Txt>
      <Txt>
        Choose a connected Drive or Dropbox folder. Each save creates a separate
        dated backup. Video files and sign-in credentials are excluded.
      </Txt>
      <View style={layout.wrap}>
        {library.sources.map((s) => (
          <Chip
            key={s.id}
            selected={sourceId === s.id}
            onPress={() => {
              setSourceId(s.id);
              setFiles([]);
            }}
          >
            {s.name} · {s.provider === "dropbox" ? "Dropbox" : "Drive"}
          </Chip>
        ))}
      </View>
      <Button variant="ghost" onPress={() => router.push("/storage")}>
        Connect or choose folders
      </Button>
      <Txt weight="bold">
        {source
          ? "Selected: " + source.name
          : "Choose a folder above, or connect a separate metadata folder below."}
      </Txt>
      {backupFolder ? (
        <Chip
          selected={sourceId === backupFolder.id}
          onPress={() => setSourceId(backupFolder.id)}
        >
          {backupFolder.name} · recovery folder
        </Chip>
      ) : null}
      <Txt weight="bold">Separate metadata folder</Txt>
      <Txt>
        This folder is used only for backups. Its contents do not become video
        sources or Daily Picks.
      </Txt>
      <View style={layout.wrap}>
        {library.connections
          .filter((c) => c.connected)
          .map((c) => (
            <Chip
              key={c.id}
              selected={accountId === c.id}
              onPress={() => {
                setAccountId(c.id);
                setFolders([]);
              }}
            >
              {c.email || c.name}
            </Chip>
          ))}
      </View>
      <Field
        label="Metadata folder link or path"
        value={folderInput}
        onChangeText={setFolderInput}
        autoCapitalize="none"
        placeholder="Drive folder link or Dropbox /folder"
      />
      <Button
        variant="soft"
        disabled={busy || !selectedAccount}
        onPress={() =>
          void run(async () => {
            if (selectedAccount)
              setFolders(await provider(selectedAccount).folders());
          })
        }
      >
        Browse metadata folders
      </Button>
      {folders.map((folder) => (
        <Button
          key={folder.id}
          variant="ghost"
          onPress={() => setFolderInput(folder.id)}
        >
          {folder.name}
        </Button>
      ))}
      <Button
        variant="soft"
        disabled={busy || !selectedAccount || !folderInput.trim()}
        onPress={() =>
          void run(async () => {
            if (!selectedAccount || !repository) return;
            const folderId = parseFolder(selectedAccount.provider, folderInput);
            const info =
              await provider(selectedAccount).inspectFolder(folderId);
            const folder: CloudFolder = {
              id: "backup:" + selectedAccount.id + ":" + folderId,
              connectionId: selectedAccount.id,
              provider: selectedAccount.provider,
              folderId,
              name: info.name,
              defaultStyle: "",
              defaultLabels: [],
              writable: info.writable,
            };
            await repository.setState("backup-folder:" + profileId, folder);
            setBackupFolder(folder);
            setSourceId(folder.id);
            setFiles([]);
            setNotice("Metadata recovery folder selected.");
          })
        }
      >
        Use this metadata folder
      </Button>
      <Button
        disabled={busy || !source || !connection}
        onPress={() =>
          void run(async () => {
            if (!source || !connection) return;
            const b = await makeBackup(getLibrary());
            await saveCloudBackup(
              connection,
              source,
              backupFileName(b),
              JSON.stringify(b),
            );
            setNotice("Recovery copy saved to " + source.name + ".");
            setFiles(await listCloudBackups(connection, source));
          })
        }
      >
        Save backup to selected folder
      </Button>
      <Button
        variant="soft"
        disabled={busy || !source || !connection}
        onPress={() =>
          void run(async () => {
            if (source && connection)
              setFiles(await listCloudBackups(connection, source));
          })
        }
      >
        Find recovery copies
      </Button>
      {files.slice(0, 50).map((file) => (
        <Button
          key={file.id}
          variant="ghost"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              if (source && connection) {
                setPreview(
                  await parseBackup(
                    await readCloudBackup(connection, source, file),
                  ),
                );
                setMode("missing");
              }
            })
          }
        >
          Review {file.name}
        </Button>
      ))}
    </Card>
  );
}
