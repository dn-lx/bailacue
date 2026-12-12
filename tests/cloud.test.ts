import { describe, expect, it, vi } from "vitest";
import {
  emptyLibrary,
  type CloudFolder,
  type Connection,
} from "../src/core/types";
import { parseFolder, reconcileSource, remoteId } from "../src/core/sources";
import { DropboxProvider } from "../src/services/providers/dropbox";
import { metadataSnapshot, restoreSnapshot } from "../src/core/sync";
import { connection, source, file, response, pending } from "./cloud-helpers";

describe("user-selected sources", () => {
  it.each(["google-drive", "dropbox", "mixed"] as const)(
    "keeps Salsa and Bachata folders independent with %s storage",
    (kind) => {
      const salsaConnection: Connection = {
        ...connection,
        provider: kind === "mixed" ? "google-drive" : kind,
      };
      const bachataConnection: Connection =
        kind === "mixed"
          ? { ...connection, id: "dropbox-account", provider: "dropbox" }
          : salsaConnection;
      const salsa: CloudFolder = {
        ...source,
        provider: salsaConnection.provider,
        defaultLabels: ["Salsa class"],
      };
      const bachata: CloudFolder = {
        ...source,
        id: "bachata",
        name: "Bachata",
        folderId: "bachata-folder",
        connectionId: bachataConnection.id,
        provider: bachataConnection.provider,
        defaultStyle: "Bachata",
        defaultLabels: ["Bachata class"],
      };
      let library = {
        ...emptyLibrary(),
        connections:
          kind === "mixed"
            ? [salsaConnection, bachataConnection]
            : [salsaConnection],
        sources: [salsa, bachata],
      };
      library = reconcileSource(library, salsa, [
        { ...file, fileId: "salsa-video" },
      ]);
      library = reconcileSource(library, bachata, [
        { ...file, fileId: "bachata-video" },
      ]);
      expect(library.sources).toHaveLength(2);
      expect(
        library.videos.map((video) => [
          video.style,
          video.labels,
          video.remote?.sourceIds,
        ]),
      ).toEqual([
        ["Salsa", ["Salsa class"], [salsa.id]],
        ["Bachata", ["Bachata class"], [bachata.id]],
      ]);
      library.videos[0] = {
        ...library.videos[0],
        labels: ["Artist A"],
        importance: 5,
      };
      library = reconcileSource(library, salsa, []);
      expect(library.videos[0].available).toBe(false);
      expect(library.videos[1].available).toBe(true);
      library = reconcileSource(library, salsa, [
        { ...file, fileId: "salsa-video" },
      ]);
      expect(library.videos[0]).toMatchObject({
        labels: ["Artist A"],
        importance: 5,
        available: true,
      });
      const restored = restoreSnapshot(
        metadataSnapshot(library),
        emptyLibrary(),
      );
      expect(
        restored.sources.map((folder) => [
          folder.name,
          folder.defaultStyle,
          folder.defaultLabels,
        ]),
      ).toEqual([
        ["Salsa", "Salsa", ["Salsa class"]],
        ["Bachata", "Bachata", ["Bachata class"]],
      ]);
    },
  );
  it("deduplicates a file across folders and preserves labels and ratings with numeric titles after rename/reconnect", () => {
    let library = {
      ...emptyLibrary(),
      connections: [connection],
      sources: [source, { ...source, id: "s2", folderId: "folder-b" }],
    };
    library = reconcileSource(library, source, [file]);
    library.videos[0] = {
      ...library.videos[0],
      title: "My move",
      labels: ["Personal"],
      importance: 5,
      notes: [{ id: "note", text: "Small steps", createdAt: "now" }],
    };
    library = reconcileSource(library, library.sources[1], [
      { ...file, name: "Renamed.mp4" },
    ]);
    expect(library.videos).toHaveLength(1);
    expect(library.videos[0]).toMatchObject({
      title: "Renamed",
      labels: ["Personal"],
      importance: 5,
      remote: { sourceIds: ["s", "s2"] },
    });
    library = reconcileSource(library, source, []);
    expect(library.videos[0].available).toBe(true);
    library = reconcileSource(library, library.sources[1], []);
    expect(library.videos[0].available).toBe(false);
    library = reconcileSource(library, source, [file]);
    expect(library.videos[0].notes[0].text).toBe("Small steps");
    expect(library.videos[0].available).toBe(true);
    expect(remoteId({ ...connection, id: "new-device-connection" }, "f")).toBe(
      library.videos[0].id,
    );
    expect(
      remoteId({ ...connection, accountId: "someone-else" }, "f"),
    ).not.toBe(library.videos[0].id);
  });
  it("parses folder links/paths without confusing shared Dropbox links for folders", () => {
    expect(
      parseFolder(
        "google-drive",
        "https://drive.google.com/drive/folders/abc-123?usp=sharing",
      ),
    ).toBe("abc-123");
    expect(parseFolder("dropbox", "/Dance/Salsa/")).toBe("/Dance/Salsa");
    expect(() =>
      parseFolder("dropbox", "https://dropbox.com/s/a/video"),
    ).toThrow(/path/);
  });
  it("syncs metadata without paths, credentials, thumbnails or device preferences", () => {
    let library = reconcileSource(
      { ...emptyLibrary(), connections: [connection], sources: [source] },
      source,
      [file],
    );
    library.videos[0] = {
      ...library.videos[0],
      offlineUri: "file:///private/video.mp4",
      thumbnail: "file:///private/thumb.jpg",
      storagePreference: "offline",
    };
    library.sources[0] = {
      ...library.sources[0],
      numberUploads: true,
      renameResult: {
        phase: "complete",
        total: 1,
        processed: 1,
        renamed: 0,
        alreadyNamed: 0,
        pending: 0,
        failures: [
          {
            fileId: "f",
            fileName: "video.mp4",
            message: "file:///private/phone-copy.mp4",
          },
        ],
        updatedAt: "now",
      },
    };
    const snapshot = metadataSnapshot(library),
      serialised = JSON.stringify(snapshot);
    expect(serialised).not.toContain("file://");
    expect(serialised).not.toContain("dropboxAppKey");
    expect(snapshot.connections[0].connected).toBe(false);
    expect(snapshot.sources[0].numberUploads).toBe(true);
    expect(snapshot.sources[0]).not.toHaveProperty("renameResult");
    expect(
      restoreSnapshot(snapshot, emptyLibrary()).videos[0].offlineUri,
    ).toBeUndefined();
    expect(restoreSnapshot(snapshot, library).videos[0].offlineUri).toBe(
      "file:///private/video.mp4",
    );
  });
});

describe("Dropbox adapter (mock HTTP)", () => {
  it("paginates nested folders and maps duration in milliseconds, excluding non-video files", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          entries: [
            {
              ".tag": "file",
              id: "id:v",
              name: "Move.mov",
              size: 10,
              media_info: {
                ".tag": "metadata",
                metadata: { ".tag": "video", duration: 12500 },
              },
            },
            { ".tag": "file", id: "id:txt", name: "readme.txt" },
          ],
          cursor: "next",
          has_more: true,
        }),
      )
      .mockResolvedValueOnce(
        response({
          entries: [{ ".tag": "file", id: "id:two", name: "Second.mp4" }],
          cursor: "done",
          has_more: false,
        }),
      );
    const adapter = new DropboxProvider(async () => "own-token", request);
    const videos = (
      await adapter.listVideos({
        ...source,
        provider: "dropbox",
        folderId: "/Dance/Salsa",
      })
    ).videos;
    expect(videos).toHaveLength(2);
    expect(videos[0].duration).toBe(12.5);
    expect(request.mock.calls[1][0]).toContain("list_folder/continue");
    expect(request.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer own-token",
    );
  });
  it("resolves a fresh temporary media link and refuses unexpected origins", async () => {
    const adapter = new DropboxProvider(
      async () => "token",
      vi
        .fn()
        .mockResolvedValue(response({ link: "https://evil.example/file" })),
    );
    await expect(adapter.playback("id:v")).rejects.toMatchObject({
      code: "invalid",
    });
  });
  it.each([
    [401, "reauth"],
    [403, "permission"],
    [409, "missing"],
  ])("handles Dropbox status %s", async (status, code) => {
    const adapter = new DropboxProvider(
      async () => "token",
      vi.fn().mockResolvedValue(response({}, status as number)),
    );
    await expect(adapter.inspectFolder("/private")).rejects.toMatchObject({
      code,
    });
  });
});
