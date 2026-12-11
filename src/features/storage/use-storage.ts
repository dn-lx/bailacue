// State and actions of the Storage screen: connect accounts, save folders,
// refresh, rename files and disconnect.
import { danceTypes } from "../../core/dances";
import { useEffect, useRef, useState } from "react";
import { GoogleDriveSetupError } from "../../services/cloud/google-error";
import { useLibrary } from "../../services/store";
import {
  connectAccount,
  disconnectAccount,
} from "../../services/cloud/accounts";
import { provider } from "../../services/cloud/provider";
import { sourceRenamePreview } from "../../core/numbering";
import { scanSource } from "../../services/cloud/scan";
import { parseFolder } from "../../core/sources";
import {
  uid,
  type CloudFolder,
  type Connection,
  type DanceStyle,
  type SourceRenameProgress,
} from "../../core/types";
import { deleteMedia } from "../../services/media";

export function useStorage() {
  const { library, update, commit, getLibrary } = useLibrary();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [googleSetupError, setGoogleSetupError] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [folder, setFolder] = useState("");
  const [name, setName] = useState("");
  const [style, setStyle] = useState<DanceStyle>("Bachata");
  const [labels, setLabels] = useState<string[]>([]);
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [editId, setEditId] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState("");
  const [removeFolder, setRemoveFolder] = useState("");
  const [setup, setSetup] = useState(false);
  const [appKey, setAppKey] = useState(library.cloudSettings.dropboxAppKey);
  const [renamePreview, setRenamePreview] =
    useState<ReturnType<typeof sourceRenamePreview>>();
  const [renameProgress, setRenameProgress] = useState<{
    sourceId: string;
    progress: SourceRenameProgress;
  }>();
  const [pausing, setPausing] = useState(false);
  const renameController = useRef<AbortController | null>(null);
  useEffect(() => () => renameController.current?.abort(), []);
  const selected = library.connections.find((c) => c.id === accountId);
  async function run(id: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(id);
    setError("");
    setGoogleSetupError(false);
    try {
      await action();
    } catch (e) {
      setGoogleSetupError(e instanceof GoogleDriveSetupError);
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function connect(kind: Connection["provider"], write = false) {
    await run(kind, async () => {
      const connection = await connectAccount(
        kind,
        library.cloudSettings.dropboxAppKey,
        write,
      );
      update((l) => ({
        ...l,
        connections: [
          ...l.connections.filter((c) => c.id !== connection.id),
          connection,
        ],
      }));
      setAccountId(connection.id);
      setFolders([]);
    });
  }
  async function refresh(source: CloudFolder) {
    await scanSource({ commit, getLibrary }, source.id);
  }
  async function previewNames(source: CloudFolder) {
    await refresh(source);
    setRenamePreview(sourceRenamePreview(getLibrary(), source.id));
  }
  async function applyNames() {
    if (!renamePreview) return;
    const reviewed = renamePreview;
    setRenamePreview(undefined);
    setPausing(false);
    const controller = new AbortController();
    renameController.current = controller;
    setRenameProgress({
      sourceId: reviewed.sourceId,
      progress: {
        phase: "scanning",
        total: 0,
        processed: 0,
        renamed: 0,
        alreadyNamed: 0,
        pending: 0,
        failures: [],
      },
    });
    try {
      await scanSource({ commit, getLibrary }, reviewed.sourceId, {
        rename: true,
        fileIds: reviewed.items.map((item) => item.fileId),
        signal: controller.signal,
        onProgress: (progress) =>
          setRenameProgress({ sourceId: reviewed.sourceId, progress }),
      });
    } catch (error) {
      setRenameProgress(undefined);
      throw error;
    } finally {
      renameController.current = null;
      setPausing(false);
    }
  }
  function edit(source: CloudFolder) {
    setAccountId(source.connectionId);
    setFolder(source.folderId);
    setName(source.name);
    setStyle(source.defaultStyle);
    setLabels(source.defaultLabels);
    setEditId(source.id);
  }
  async function saveSource() {
    if (!selected) throw new Error("Choose a connected storage account first.");
    const folderId = parseFolder(selected.provider, folder);
    if (
      library.sources.some(
        (s) =>
          s.connectionId === selected.id &&
          s.folderId === folderId &&
          s.id !== editId,
      )
    )
      throw new Error(
        "This folder is already connected. Edit its name or defaults below.",
      );
    const adapter = provider(selected);
    const info = await adapter.inspectFolder(folderId);
    const source: CloudFolder = {
      id: editId || uid(),
      connectionId: selected.id,
      provider: selected.provider,
      folderId,
      name: name.trim() || info.name,
      defaultStyle: style,
      defaultDanceId: danceTypes(library).find((d) => d.name === style)?.id,
      defaultLabels: labels,
      writable: info.writable,
      numbering: editId
        ? library.sources.find((s) => s.id === editId)?.numbering
        : undefined,
      numberUploads: editId
        ? library.sources.find((s) => s.id === editId)?.numberUploads === true
        : false,
      renameResult: editId
        ? library.sources.find((s) => s.id === editId)?.renameResult
        : undefined,
    };
    if (editId) {
      const old = library.sources.find((s) => s.id === editId)!;
      if (old.connectionId !== source.connectionId || old.folderId !== folderId)
        throw new Error(
          "To choose a different account or folder, add a new source. Existing video associations are preserved.",
        );
    }
    await commit((l) => ({
      ...l,
      sources: [...l.sources.filter((s) => s.id !== source.id), source],
    }));
    await scanSource({ commit, getLibrary }, source.id);
    setFolder("");
    setName("");
    setEditId("");
    setFolders([]);
  }
  async function detach(source: CloudFolder) {
    const orphaned = library.videos.filter(
      (v) =>
        v.remote?.sourceIds.includes(source.id) &&
        v.remote.sourceIds.length === 1 &&
        !v.sharedGrantId,
    );
    for (const video of orphaned) {
      if (video.offlineUri) await deleteMedia(video.offlineUri);
      if (video.thumbnail?.startsWith("file:"))
        await deleteMedia(video.thumbnail);
    }
    const ids = new Set(orphaned.map((v) => v.id));
    update((l) => ({
      ...l,
      sources: l.sources.filter((s) => s.id !== source.id),
      videos: l.videos.map((v) =>
        v.remote?.sourceIds.includes(source.id)
          ? {
              ...v,
              available: ids.has(v.id) ? false : v.available,
              offlineUri: ids.has(v.id) ? undefined : v.offlineUri,
              thumbnail: ids.has(v.id) ? undefined : v.thumbnail,
              remote: {
                ...v.remote,
                sourceIds: v.remote.sourceIds.filter((s) => s !== source.id),
              },
            }
          : v,
      ),
    }));
    setRemoveFolder("");
    if (editId === source.id) setEditId("");
  }
  async function disconnect(connection: Connection) {
    for (const video of library.videos.filter(
      (v) => v.remote?.connectionId === connection.id && v.offlineUri,
    )) {
      await deleteMedia(video.offlineUri!);
      if (video.thumbnail?.startsWith("file:"))
        await deleteMedia(video.thumbnail);
    }
    await disconnectAccount(connection.id);
    update((l) => ({
      ...l,
      connections: l.connections.map((c) =>
        c.id === connection.id ? { ...c, connected: false } : c,
      ),
      videos: l.videos.map((v) =>
        v.remote?.connectionId === connection.id
          ? {
              ...v,
              offlineUri: undefined,
              thumbnail: undefined,
              available: false,
              storagePreference: "online",
            }
          : v,
      ),
    }));
    setConfirmDisconnect("");
  }
  return {
    library,
    update,
    commit,
    busy,
    error,
    setError,
    googleSetupError,
    setGoogleSetupError,
    setAccountId,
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
    confirmDisconnect,
    setConfirmDisconnect,
    removeFolder,
    setRemoveFolder,
    setup,
    setSetup,
    appKey,
    setAppKey,
    renamePreview,
    setRenamePreview,
    renameProgress,
    pausing,
    setPausing,
    renameController,
    selected,
    run,
    connect,
    refresh,
    previewNames,
    applyNames,
    edit,
    saveSource,
    detach,
    disconnect,
  };
}

export type StorageState = ReturnType<typeof useStorage>;
