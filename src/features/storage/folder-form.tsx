// Form to add a folder from the chosen account, or edit one.
import { danceTypes } from "../../core/dances";
import { DancePicker } from "../../components/dance-picker";
import { LabelPicker } from "../../components/label-picker";
import { libraryLabels } from "../../core/labels";
import { View } from "react-native";
import {
  Card,
  Txt,
  Button,
  Field,
  Chip,
  Badge,
  layout,
} from "../../components/ui";
import { useTheme } from "../../components/theme";
import { provider } from "../../services/cloud/provider";
import { sourceStyle } from "../../core/numbering";
import { type CloudFolder } from "../../core/types";
import { type StorageState } from "./use-storage";

export function FolderForm({ storage }: { storage: StorageState }) {
  const t = useTheme();
  const {
    library,
    busy,
    folder,
    setFolder,
    name,
    setName,
    style,
    setStyle,
    labels,
    setLabels,
    folders,
    setFolders,
    editId,
    setEditId,
    selected,
    run,
    saveSource,
  } = storage;
  return selected ? (
    <Card>
      <Badge tone="soft">{editId ? "EDIT FOLDER" : "ADD FOLDER"}</Badge>
      <Txt weight="bold">{selected.email}</Txt>
      <Button
        variant="soft"
        disabled={!!busy || !selected.connected}
        loading={busy === "browse"}
        onPress={() =>
          run("browse", async () =>
            setFolders(await provider(selected).folders()),
          )
        }
      >
        Browse my folders
      </Button>
      {folders.length ? (
        <View style={layout.wrap}>
          {folders.slice(0, 100).map((f) => (
            <Chip
              key={f.id}
              selected={folder === f.id}
              onPress={() => {
                setFolder(f.id);
                if (!name) setName(f.name);
                setStyle(
                  sourceStyle({
                    name: f.name,
                    defaultStyle: style,
                    defaultDanceId: danceTypes(library).find(
                      (d) => d.name === style,
                    )?.id,
                  } as CloudFolder),
                );
              }}
            >
              {f.name}
            </Chip>
          ))}
        </View>
      ) : null}
      <Field
        label={
          selected.provider === "google-drive"
            ? "Drive folder link or ID"
            : "Dropbox folder path"
        }
        placeholder={
          selected.provider === "google-drive"
            ? "https://drive.google.com/drive/folders/…"
            : "/Dance/Salsa"
        }
        value={folder}
        editable={!busy}
        onChangeText={setFolder}
        autoCapitalize="none"
      />
      <Field
        label="Folder name in BailaCue"
        placeholder="Tuesday Salsa"
        value={name}
        editable={!busy}
        onChangeText={setName}
      />
      <DancePicker value={style} onChange={setStyle} />
      <LabelPicker
        label="Default labels for new videos"
        value={labels}
        options={libraryLabels(library)}
        onChange={setLabels}
      />
      <Txt size={12} color={t.muted}>
        New videos start unrated (counting as 5★) with these labels. Connecting
        and refreshing keep the filenames in your storage. Numbered names are
        optional in the source controls below. Labels, ratings and notes stay
        with each video. Browse shows top-level Dropbox folders; enter a path to
        choose a nested folder.
      </Txt>
      <Button
        onPress={() => run("source", saveSource)}
        disabled={!!busy || !selected.connected}
        loading={busy === "source"}
      >
        {editId ? "Save folder changes" : "Connect folder & find videos"}
      </Button>
      {editId ? (
        <Button
          variant="ghost"
          onPress={() => {
            setEditId("");
            setFolder("");
            setName("");
          }}
        >
          Cancel editing
        </Button>
      ) : null}
    </Card>
  ) : null;
}
