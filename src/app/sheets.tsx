import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Button, Card, Screen, Txt } from "../components/ui";
import { type BackupEnvelope } from "../core/backups";
import { type SheetBook } from "../services/sheets/client";
import {
  stateKey,
  syncSheet,
  type SheetSyncState,
} from "../services/sheets/sync";
import { configureBackgroundSync } from "../services/sheets/background";
import { useLibrary } from "../services/store";
import { RecoverMetadata } from "../components/sheets/recover-metadata";
import { ConnectedSpreadsheet } from "../components/sheets/connected-spreadsheet";
import { ChooseDestination } from "../components/sheets/choose-destination";
export default function Sheets() {
  const { library, getLibrary, commit, repository, profileId } = useLibrary();
  const [state, setState] = useState<SheetSyncState>();
  const [connectionId, setConnectionId] = useState("");
  const [url, setUrl] = useState("");
  const [book, setBook] = useState<SheetBook>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [versions, setVersions] = useState<
    { id: string; savedAt: string; load: () => Promise<BackupEnvelope> }[]
  >([]);
  const [recovery, setRecovery] = useState<BackupEnvelope>();
  useEffect(() => {
    const load = () =>
      repository
        ?.getState<SheetSyncState>(stateKey(profileId))
        .then((value) => {
          setState(value ?? undefined);
          if (value) setConnectionId(value.connectionId);
        });
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [repository, profileId]);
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
  async function save(value: SheetSyncState) {
    if (!repository) return;
    await repository.setState(stateKey(profileId), value);
    setState(value);
    const states = await Promise.all(
      (await repository.profiles()).map((p) =>
        repository.getState<SheetSyncState>(stateKey(p.id)),
      ),
    );
    await configureBackgroundSync(states.some((s) => s?.enabled));
  }
  async function sync(choice?: "phone" | "sheet") {
    if (repository)
      setState(
        await syncSheet({
          repository,
          profileId,
          get: getLibrary,
          commit,
          choice,
          manual: true,
        }),
      );
  }
  async function connected(id: string, base: SheetSyncState["base"]) {
    await save({
      enabled: true,
      spreadsheetId: id,
      connectionId,
      base,
      pending: true,
      message: "Connected. Syncing your metadata…",
    });
    await sync();
    setBook(undefined);
  }
  const accounts = library.connections.filter(
    (c) => c.provider === "google-drive" && c.connected && c.writable,
  );
  return (
    <Screen
      title="Spreadsheet sync"
      subtitle="Labels, ratings, settings and recovery history in your own Google Sheet."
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
      <Card>
        <Txt size={21} weight="display">
          Your library, recoverable
        </Txt>
        <Txt>
          Changes sync while BailaCue is open and when you return. Offline
          changes stay queued in SQLite. Background sync depends on your phone’s
          battery and scheduling settings; it cannot run continuously.
        </Txt>
        <Txt>
          Editable tabs: Labels, Config and video titles, dance, ratings and
          labels. Notes and other metadata are saved in recovery data. Each
          update keeps dated versions. Video files and credentials stay outside
          the spreadsheet.
        </Txt>
      </Card>
      {state?.spreadsheetId ? (
        <ConnectedSpreadsheet
          state={state}
          busy={busy}
          run={run}
          save={save}
          sync={sync}
          setVersions={setVersions}
          getLibrary={getLibrary}
          versions={versions}
          setRecovery={setRecovery}
          setNotice={setNotice}
        />
      ) : null}
      {recovery ? (
        <RecoverMetadata
          recovery={recovery}
          busy={busy}
          run={run}
          repository={repository}
          profileId={profileId}
          getLibrary={getLibrary}
          commit={commit}
          setRecovery={setRecovery}
          setNotice={setNotice}
        />
      ) : null}
      <ChooseDestination
        state={state}
        accounts={accounts}
        connectionId={connectionId}
        setConnectionId={setConnectionId}
        setBook={setBook}
        busy={busy}
        run={run}
        getLibrary={getLibrary}
        connected={connected}
        url={url}
        setUrl={setUrl}
        book={book}
      />
    </Screen>
  );
}
