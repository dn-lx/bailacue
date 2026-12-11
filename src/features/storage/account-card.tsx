// One connected account: choose it, reconnect it or disconnect it.
import { Card, Txt, Button, Badge, Row } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type Connection } from "../../core/types";
import { type StorageState } from "./use-storage";

export function AccountCard({
  storage,
  connection,
}: {
  storage: StorageState;
  connection: Connection;
}) {
  const t = useTheme();
  const {
    busy,
    setAccountId,
    setFolder,
    setFolders,
    setEditId,
    confirmDisconnect,
    setConfirmDisconnect,
    run,
    connect,
    disconnect,
  } = storage;
  return (
    <Card>
      <Badge tone={connection.connected ? "accent" : "soft"}>
        {connection.provider === "google-drive" ? "GOOGLE DRIVE" : "DROPBOX"}
      </Badge>
      <Txt weight="bold">{connection.email}</Txt>
      <Txt color={t.muted}>
        {connection.connected
          ? "Connected on this device"
          : "Disconnected · notes and ratings preserved"}
      </Txt>
      <Row style={{ flexWrap: "wrap" }}>
        <Button
          variant="soft"
          disabled={!!busy}
          onPress={() => {
            setAccountId(connection.id);
            setFolders([]);
            setEditId("");
            setFolder("");
          }}
        >
          Choose this account
        </Button>
        <Button
          variant="ghost"
          disabled={!!busy}
          onPress={() => connect(connection.provider, connection.writable)}
        >
          Reconnect
        </Button>
      </Row>
      {connection.provider === "google-drive" && !connection.writable ? (
        <Button
          variant="ghost"
          onPress={() => connect("google-drive", true)}
          disabled={!!busy}
        >
          Allow uploads to my Drive
        </Button>
      ) : null}
      <Button
        variant="ghost"
        onPress={() => setConfirmDisconnect(connection.id)}
      >
        Disconnect & remove phone copies
      </Button>
      {confirmDisconnect === connection.id ? (
        <>
          <Txt>
            This removes this account’s downloads from BailaCue and disconnects
            storage. Your notes, ratings and original online files are kept.
          </Txt>
          <Row>
            <Button
              onPress={() => run("disconnect", () => disconnect(connection))}
              disabled={!!busy}
            >
              Confirm disconnect
            </Button>
            <Button variant="soft" onPress={() => setConfirmDisconnect("")}>
              Keep connected
            </Button>
          </Row>
        </>
      ) : null}
    </Card>
  );
}
