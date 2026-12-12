// Shared setup for these tests.
import { type CloudFolder, type Connection } from "../src/core/types";
import { type PendingUpload } from "../src/services/cloud/upload-engine";

export const connection: Connection = {
  id: "c",
  provider: "google-drive",
  accountId: "my-account",
  name: "Dancer",
  email: "dancer@example.com",
  writable: true,
  connected: true,
};
export const source: CloudFolder = {
  id: "s",
  connectionId: "c",
  provider: "google-drive",
  folderId: "folder-a",
  name: "Salsa",
  defaultStyle: "Salsa",
  defaultLabels: ["Class"],
  writable: true,
};
export const file = {
  fileId: "f",
  name: "Footwork.mp4",
  mimeType: "video/mp4",
  size: 10,
  duration: 30,
  modifiedAt: "",
  canDownload: true,
};
export const response = (
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers,
  });
export const pending: PendingUpload = {
  id: "unique-job",
  videoId: "local",
  sourceId: "s",
  provider: "google-drive",
  name: "Footwork.mp4",
  mimeType: "video/mp4",
  size: 10,
  fileId: "",
  offset: 0,
  status: "queued",
  keepCopy: true,
};
