// Creates, checks and merges backup files. A backup from outside is not trusted,
// so every field is validated before it can reach your library.
import { uid, type Library } from "./types";
import { metadataSnapshot, restoreSnapshot } from "./sync";
import { validatePortableLibrary } from "./backup-validation";
export type PortableLibrary = ReturnType<typeof metadataSnapshot>;
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
export type BackupEnvelope = {
  format: "bailacue-backup";
  version: 1;
  id: string;
  createdAt: string;
  library: PortableLibrary;
  checksum: string;
};
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  return (
    "{" +
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
      .join(",") +
    "}"
  );
}
export async function createBackup(
  library: Library,
  digest: (text: string) => Promise<string>,
): Promise<BackupEnvelope> {
  const portable = validatePortableLibrary(metadataSnapshot(library));
  const content = {
    format: "bailacue-backup" as const,
    version: 1 as const,
    id: uid(),
    createdAt: new Date().toISOString(),
    library: portable,
  };
  const payload = canonical(content);
  if (new TextEncoder().encode(payload).byteLength > MAX_BACKUP_BYTES)
    throw new Error(
      "This metadata backup is larger than 25 MB. Reduce its size before exporting.",
    );
  return { ...content, checksum: await digest(payload) };
}
export async function readBackup(
  raw: string,
  digest: (text: string) => Promise<string>,
): Promise<BackupEnvelope> {
  if (raw.length > MAX_BACKUP_BYTES)
    throw new Error("This backup is too large to import on this device.");
  if (new TextEncoder().encode(raw).byteLength > MAX_BACKUP_BYTES)
    throw new Error("This backup is too large to import on this device.");
  let value: any;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error("The selected file is not a valid BailaCue backup.");
  }
  if (
    !value ||
    value.format !== "bailacue-backup" ||
    value.version !== 1 ||
    typeof value.id !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.checksum !== "string"
  )
    throw new Error("Choose a BailaCue backup file created by this app.");
  const { checksum, ...content } = value;
  if ((await digest(canonical(content))) !== checksum)
    throw new Error(
      "This backup is incomplete or has changed. Choose another backup; your library has not been replaced.",
    );
  return {
    ...content,
    checksum,
    library: validatePortableLibrary(content.library),
  } as BackupEnvelope;
}
export function mergeBackup(
  snapshot: PortableLibrary,
  local: Library,
  mode: "missing" | "backup",
): Library {
  const restored = restoreSnapshot(snapshot, local);
  function merge<T extends { id: string }>(current: T[], remote: T[]): T[] {
    const map = new Map(
      (mode === "backup" ? current : remote).map((v) => [v.id, v]),
    );
    for (const value of mode === "backup" ? remote : current)
      map.set(value.id, value);
    return [...map.values()];
  }
  return {
    ...(mode === "backup" ? restored : local),
    videos: merge(local.videos, restored.videos),
    sources: merge(local.sources, restored.sources),
    connections: merge(local.connections, restored.connections),
    playlists: merge(local.playlists, restored.playlists),
    sessions: merge(local.sessions, restored.sessions),
    youtubeSources: merge(
      local.youtubeSources ?? [],
      restored.youtubeSources ?? [],
    ),
    danceTypes: merge(local.danceTypes ?? [], restored.danceTypes ?? []),
    labels: [...new Set([...(local.labels ?? []), ...(restored.labels ?? [])])],
    feedback:
      mode === "backup"
        ? { ...local.feedback, ...restored.feedback }
        : { ...restored.feedback, ...local.feedback },
    activePractice: local.activePractice
      ? { ...local.activePractice, running: false }
      : undefined,
  };
}
