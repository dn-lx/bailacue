// "Backups" screen: save or restore the library as a file or to your own cloud storage,
// and go back to an earlier restore point. Video files themselves are not in a backup.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Card, Screen, Txt } from "../components/ui";
import { type BackupEnvelope } from "../core/backups";
import type { CloudFolder } from "../core/types";
import { type CloudBackupFile } from "../services/cloud/backup";
import type { Checkpoint } from "../services/local/types";
import { useLibrary } from "../services/store";
import { RecentRecoveryPoints } from "../components/backups/recent-recovery-points";
import { ReviewRecovery } from "../components/backups/review-recovery";
import { CloudRecoveryFolder } from "../components/backups/cloud-recovery-folder";
import { LocalBackupInfo } from "../components/backups/local-backup-info";
export default function Backups() {
  const {
    library,
    getLibrary,
    commit,
    repository,
    profileId,
    profiles,
    selectProfile,
  } = useLibrary();
  const [sourceId, setSourceId] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<BackupEnvelope>();
  const [files, setFiles] = useState<CloudBackupFile[]>([]);
  const [points, setPoints] = useState<Checkpoint[]>([]);
  const [mode, setMode] = useState<"missing" | "backup">("missing");
  const [backupFolder, setBackupFolder] = useState<CloudFolder>();
  const [accountId, setAccountId] = useState("");
  const [folderInput, setFolderInput] = useState("");
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void repository
      ?.getState<CloudFolder>("backup-folder:" + profileId)
      .then((folder) => {
        if (folder) {
          setBackupFolder(folder);
          setSourceId(folder.id);
        }
      });
  }, [repository, profileId]);
  useEffect(() => {
    void repository?.checkpoints(profileId).then(setPoints);
  }, [repository, profileId, preview]);
  const source =
    sourceId === backupFolder?.id
      ? backupFolder
      : library.sources.find((s) => s.id === sourceId);
  const selectedAccount = library.connections.find((c) => c.id === accountId);
  const connection = library.connections.find(
    (c) => c.id === source?.connectionId,
  );
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen
      title="Backups & recovery"
      subtitle="Your library on this phone. Recovery copies in storage you choose."
      action={
        <Button variant="ghost" onPress={() => router.back()}>
          Done
        </Button>
      }
    >
      {notice ? (
        <Card>
          <Txt accessibilityRole="alert">{notice}</Txt>
        </Card>
      ) : null}
      <LocalBackupInfo
        profiles={profiles}
        profileId={profileId}
        busy={busy}
        run={run}
        selectProfile={selectProfile}
        getLibrary={getLibrary}
        setNotice={setNotice}
        setPreview={setPreview}
        setMode={setMode}
      />
      <CloudRecoveryFolder
        library={library}
        sourceId={sourceId}
        setSourceId={setSourceId}
        setFiles={setFiles}
        source={source}
        backupFolder={backupFolder}
        accountId={accountId}
        setAccountId={setAccountId}
        setFolders={setFolders}
        folderInput={folderInput}
        setFolderInput={setFolderInput}
        busy={busy}
        selectedAccount={selectedAccount}
        run={run}
        folders={folders}
        repository={repository}
        profileId={profileId}
        setBackupFolder={setBackupFolder}
        setNotice={setNotice}
        connection={connection}
        getLibrary={getLibrary}
        files={files}
        setPreview={setPreview}
        setMode={setMode}
      />
      {preview ? (
        <ReviewRecovery
          preview={preview}
          mode={mode}
          setMode={setMode}
          busy={busy}
          run={run}
          repository={repository}
          profileId={profileId}
          getLibrary={getLibrary}
          commit={commit}
          setPreview={setPreview}
          setNotice={setNotice}
          setPoints={setPoints}
        />
      ) : null}
      {points.length ? (
        <RecentRecoveryPoints
          points={points}
          busy={busy}
          run={run}
          repository={repository}
          profileId={profileId}
          setPreview={setPreview}
          setMode={setMode}
        />
      ) : null}
    </Screen>
  );
}
