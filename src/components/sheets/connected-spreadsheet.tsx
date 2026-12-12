// Status and actions for the connected spreadsheet.
import { Linking, Switch, View } from "react-native";
import { Button, Card, Txt } from "../ui";
import { type BackupEnvelope } from "../../core/backups";
import { clientFor, type SheetSyncState } from "../../services/sheets/sync";
import type { Dispatch, SetStateAction } from "react";
import type { Library } from "../../core/types";

export function ConnectedSpreadsheet({
  state,
  busy,
  run,
  save,
  sync,
  setVersions,
  getLibrary,
  versions,
  setRecovery,
  setNotice,
}: {
  state: SheetSyncState;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  save: (value: SheetSyncState) => Promise<void>;
  sync: (choice?: "phone" | "sheet" | undefined) => Promise<void>;
  setVersions: Dispatch<
    SetStateAction<
      { id: string; savedAt: string; load: () => Promise<BackupEnvelope> }[]
    >
  >;
  getLibrary: () => Library;
  versions: {
    id: string;
    savedAt: string;
    load: () => Promise<BackupEnvelope>;
  }[];
  setRecovery: Dispatch<SetStateAction<BackupEnvelope | undefined>>;
  setNotice: Dispatch<SetStateAction<string>>;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        Connected spreadsheet
      </Txt>
      <Txt>{state.message ?? "Ready to sync"}</Txt>
      <Txt>
        Last successful sync:{" "}
        {state.lastSuccess
          ? new Date(state.lastSuccess).toLocaleString()
          : "Waiting for first sync"}
      </Txt>
      <Txt>
        {state.pending
          ? "Phone changes or spreadsheet updates are waiting."
          : "No changes waiting at the last check."}
      </Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Txt style={{ flex: 1 }}>Automatic sync</Txt>
        <Switch
          accessibilityLabel="Automatic spreadsheet sync"
          value={state.enabled}
          disabled={busy}
          onValueChange={(enabled) =>
            void run(async () => {
              await save({ ...state, enabled });
              if (enabled) await sync();
            })
          }
        />
      </View>
      <Button
        disabled={busy || !state.enabled}
        loading={busy}
        onPress={() => void run(() => sync())}
      >
        Sync now
      </Button>
      <Button
        variant="soft"
        onPress={() =>
          void Linking.openURL(
            "https://docs.google.com/spreadsheets/d/" + state.spreadsheetId,
          )
        }
      >
        Open spreadsheet
      </Button>
      {state.conflicts?.length ? (
        <>
          <Txt weight="bold">Review conflicting changes</Txt>
          <Txt>
            Both versions changed {state.conflicts.slice(0, 8).join(", ")}.
            Choose which conflicting values to keep. Other edits are combined
            and versions remain recoverable.
          </Txt>
          {state.conflictDetails?.map((detail) => (
            <View key={detail.field} style={{ gap: 4 }}>
              <Txt weight="bold">{detail.field}</Txt>
              <Txt>Phone: {detail.phone}</Txt>
              <Txt>Spreadsheet: {detail.sheet}</Txt>
            </View>
          ))}
          <Button disabled={busy} onPress={() => void run(() => sync("phone"))}>
            Keep phone’s conflicting values
          </Button>
          <Button
            disabled={busy}
            variant="soft"
            onPress={() => void run(() => sync("sheet"))}
          >
            Keep spreadsheet’s conflicting values
          </Button>
        </>
      ) : null}
      <Button
        disabled={busy}
        variant="soft"
        onPress={() =>
          void run(async () => {
            setVersions(
              await clientFor(getLibrary(), state.connectionId).history(
                state.spreadsheetId,
              ),
            );
          })
        }
      >
        Find spreadsheet recovery versions
      </Button>
      {versions.map((version) => (
        <Button
          key={version.id}
          variant="ghost"
          disabled={busy}
          onPress={() =>
            void run(async () => setRecovery(await version.load()))
          }
        >
          Review {new Date(version.savedAt).toLocaleString()}
        </Button>
      ))}
      <Button
        variant="ghost"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await save({ ...state, enabled: false });
            setNotice(
              "Automatic sync paused. The spreadsheet and all recovery versions are kept.",
            );
          })
        }
      >
        Pause sync
      </Button>
    </Card>
  );
}
