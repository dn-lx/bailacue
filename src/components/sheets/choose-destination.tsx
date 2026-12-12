// Pick or create the spreadsheet to sync with.
import { router } from "expo-router";
import { View } from "react-native";
import { Button, Card, Chip, Field, Txt, layout } from "../ui";
import { metadataSnapshot } from "../../core/sync";
import { emptyLibrary } from "../../core/types";
import { makeBackup } from "../../services/backup";
import { spreadsheetId, type SheetBook } from "../../services/sheets/client";
import { titles } from "../../services/sheets/codec";
import { clientFor, type SheetSyncState } from "../../services/sheets/sync";
import type { Connection, Library } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function ChooseDestination({
  state,
  accounts,
  connectionId,
  setConnectionId,
  setBook,
  busy,
  run,
  getLibrary,
  connected,
  url,
  setUrl,
  book,
}: {
  state: SheetSyncState | undefined;
  accounts: Connection[];
  connectionId: string;
  setConnectionId: Dispatch<SetStateAction<string>>;
  setBook: Dispatch<SetStateAction<SheetBook | undefined>>;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  getLibrary: () => Library;
  connected: (id: string, base: SheetSyncState["base"]) => Promise<void>;
  url: string;
  setUrl: Dispatch<SetStateAction<string>>;
  book: SheetBook | undefined;
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        {state?.spreadsheetId
          ? "Choose another destination"
          : "Connect a spreadsheet"}
      </Txt>
      <Txt>
        Google Drive write permission and Google Sheets API are required. Use a
        spreadsheet owned by an account you connect here. BailaCue creates six
        named tabs; other tabs are preserved.
      </Txt>
      <View style={layout.wrap}>
        {accounts.map((c) => (
          <Chip
            key={c.id}
            selected={connectionId === c.id}
            onPress={() => {
              setConnectionId(c.id);
              setBook(undefined);
            }}
          >
            {c.email || c.name}
          </Chip>
        ))}
      </View>
      {!accounts.length ? (
        <Txt>
          Connect Google Drive and allow uploads in Video storage first.
        </Txt>
      ) : null}
      <Button variant="ghost" onPress={() => router.push("/storage")}>
        Manage Google accounts
      </Button>
      <Button
        disabled={busy || !connectionId}
        onPress={() =>
          void run(async () => {
            const b = await makeBackup(getLibrary());
            const remote = await clientFor(getLibrary(), connectionId).create(
              b,
            );
            await connected(remote.book.spreadsheetId, b.library);
          })
        }
      >
        Create my BailaCue spreadsheet
      </Button>
      <Field
        label="Existing Google spreadsheet URL or ID"
        autoCapitalize="none"
        value={url}
        onChangeText={(v) => {
          setUrl(v);
          setBook(undefined);
        }}
        placeholder="https://docs.google.com/spreadsheets/d/…"
      />
      <Button
        variant="soft"
        disabled={busy || !connectionId || !url.trim()}
        onPress={() =>
          void run(async () => {
            setBook(
              await clientFor(getLibrary(), connectionId).inspect(
                spreadsheetId(url),
              ),
            );
          })
        }
      >
        Review spreadsheet
      </Button>
      {book ? (
        <>
          <Txt weight="bold">{book.properties.title}</Txt>
          <Txt>
            {book.sheets.some((s) => titles.includes(s.properties.title as any))
              ? "Existing BailaCue data will be read and compared with your phone. Conflicting changes require review."
              : "Add BailaCue tabs and a recovery copy of this phone’s library? Existing tabs are kept."}
          </Txt>
          <Button
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const client = clientFor(getLibrary(), connectionId);
                if (
                  book.sheets.some((s) =>
                    titles.includes(s.properties.title as any),
                  )
                ) {
                  await client.read(book.spreadsheetId);
                  await connected(
                    book.spreadsheetId,
                    metadataSnapshot(emptyLibrary()),
                  );
                } else {
                  const b = await makeBackup(getLibrary());
                  await client.initialize(book, b);
                  await connected(book.spreadsheetId, b.library);
                }
              })
            }
          >
            Confirm spreadsheet connection
          </Button>
          <Button variant="ghost" onPress={() => setBook(undefined)}>
            Cancel
          </Button>
        </>
      ) : null}
    </Card>
  );
}
