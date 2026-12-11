// One connected folder: status, refresh, numbering, edit and disconnect.
import { View, Switch } from "react-native";
import { Card, Txt, Button, Badge, Row } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { sourceStyle } from "../../core/numbering";
import { type CloudFolder } from "../../core/types";
import { RenamePreview } from "./rename-preview";
import { RenameResult } from "./rename-result";
import { type StorageState } from "./use-storage";

export function SourceCard({
  storage,
  source,
}: {
  storage: StorageState;
  source: CloudFolder;
}) {
  const t = useTheme();
  const {
    library,
    commit,
    busy,
    removeFolder,
    setRemoveFolder,
    run,
    refresh,
    previewNames,
    edit,
    detach,
  } = storage;
  return (
    <Card>
      <Txt size={21} weight="display">
        {source.name}
      </Txt>
      <Row>
        <Badge
          tone={
            source.writable &&
            library.connections.some(
              (c) => c.id === source.connectionId && c.connected && c.writable,
            )
              ? "accent"
              : "soft"
          }
        >
          {!library.connections.some(
            (c) => c.id === source.connectionId && c.connected,
          )
            ? "DISCONNECTED"
            : source.writable &&
                library.connections.some(
                  (c) => c.id === source.connectionId && c.writable,
                )
              ? "WRITABLE"
              : "READ ONLY"}
        </Badge>
        <Txt size={12} color={t.muted}>
          {source.provider === "dropbox" ? "Dropbox" : "Google Drive"}
        </Txt>
      </Row>
      <Txt color={t.muted}>
        {
          library.videos.filter((v) => v.remote?.sourceIds.includes(source.id))
            .length
        }{" "}
        videos · {sourceStyle(source)} · {source.defaultLabels.join(", ")}
      </Txt>
      <Txt size={12} color={t.muted}>
        {source.lastSyncedAt
          ? `Last refreshed ${new Date(source.lastSyncedAt).toLocaleString()}`
          : "Not refreshed yet"}
      </Txt>
      {source.error ? (
        <Txt size={13} accessibilityRole="alert" color={t.primary}>
          {source.error}
        </Txt>
      ) : null}
      <View style={{ gap: 10 }}>
        <Button
          variant="soft"
          disabled={!!busy}
          loading={busy === source.id}
          onPress={() => run(source.id, () => refresh(source))}
        >
          Refresh videos
        </Button>
        <Row style={{ justifyContent: "space-between" }}>
          <Txt weight="bold" style={{ flex: 1 }}>
            Number new uploads
          </Txt>
          <Switch
            accessibilityLabel={`Number new uploads to ${source.name}`}
            value={source.numberUploads === true}
            disabled={!!busy}
            onValueChange={(value) =>
              run(`policy-${source.id}`, async () => {
                await commit((l) => ({
                  ...l,
                  sources: l.sources.map((s) =>
                    s.id === source.id ? { ...s, numberUploads: value } : s,
                  ),
                }));
              })
            }
          />
        </Row>
        <Txt size={12} color={t.muted}>
          Off by default. Enable to give future uploads names like 0001.mp4.
          Existing and externally added files change only with the rename
          action.
        </Txt>
        <Button
          variant="soft"
          disabled={
            !!busy ||
            !source.writable ||
            !library.connections.some(
              (c) => c.id === source.connectionId && c.connected && c.writable,
            )
          }
          loading={busy === `preview-${source.id}`}
          onPress={() =>
            run(`preview-${source.id}`, () => previewNames(source))
          }
        >
          Rename existing videos…
        </Button>
        <RenamePreview storage={storage} source={source} />
        <RenameResult storage={storage} source={source} />
        <Row>
          <Button variant="ghost" onPress={() => edit(source)}>
            Edit folder
          </Button>
          <Button variant="ghost" onPress={() => setRemoveFolder(source.id)}>
            Disconnect folder
          </Button>
        </Row>
      </View>
      {removeFolder === source.id ? (
        <>
          <Txt>
            Disconnect this folder and remove downloads used only by it? Notes
            and ratings stay in your library. Online originals remain in
            storage.
          </Txt>
          <Row>
            <Button
              disabled={!!busy}
              onPress={() => run("detach", () => detach(source))}
            >
              Confirm folder disconnect
            </Button>
            <Button variant="soft" onPress={() => setRemoveFolder("")}>
              Keep folder
            </Button>
          </Row>
        </>
      ) : null}
    </Card>
  );
}
