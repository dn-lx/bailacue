import { describe, expect, it, vi } from "vitest";
import { DropboxProvider } from "../src/services/providers/dropbox";
import { defaultReminders, reminderSchedule } from "../src/core/reminders";
import {
  uploadFile,
  type PendingUpload,
} from "../src/services/cloud/upload-engine";
import { response, pending } from "./cloud-helpers";

describe("upload initiation and safe recovery (mock HTTP)", () => {
  it("recovers a renamed Dropbox upload by saved file ID without resending bytes", async () => {
    const request = vi.fn().mockResolvedValue(
      response({
        ".tag": "file",
        id: "id:ours",
        name: "0001.mp4",
        size: 10,
      }),
    );
    const read = vi.fn();
    const result = await uploadFile(
      {
        ...pending,
        provider: "dropbox",
        fileId: "id:ours",
        path: "/Salsa/job-0001.mp4",
        status: "ready",
        offset: 10,
      },
      "/Salsa",
      {
        request,
        read,
        token: async () => "token",
        persist: vi.fn(),
      },
    );
    expect(JSON.parse(request.mock.calls[0][1].body).path).toBe("id:ours");
    expect(result.fileId).toBe("id:ours");
    expect(request).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
  });
  it.each(["missing", "different"])(
    "never reuploads a confirmed Dropbox job when its ID is %s",
    async (kind) => {
      const request = vi.fn().mockResolvedValue(
        kind === "missing"
          ? response({}, 409)
          : response({
              ".tag": "file",
              id: "id:other",
              name: "0001.mp4",
              size: 10,
            }),
      );
      const read = vi.fn();
      await expect(
        uploadFile(
          {
            ...pending,
            provider: "dropbox",
            fileId: "id:ours",
            path: "/Salsa/job-0001.mp4",
          },
          "/Salsa",
          { request, read, token: async () => "token", persist: vi.fn() },
        ),
      ).rejects.toThrow(
        kind === "missing" ? /could not be found/ : /different file identity/,
      );
      expect(request).toHaveBeenCalledOnce();
      expect(read).not.toHaveBeenCalled();
    },
  );
  it("refuses a resumed folder change before requesting a token, file bytes or HTTP", async () => {
    const request = vi.fn(),
      token = vi.fn(),
      read = vi.fn(),
      persist = vi.fn();
    await expect(
      uploadFile({ ...pending, folderId: "folder-a" }, "folder-b", {
        request,
        token,
        read,
        persist,
      }),
    ).rejects.toThrow("original upload folder changed");
    for (const operation of [request, token, read, persist])
      expect(operation).not.toHaveBeenCalled();
  });
  it.each(["drive-salsa", "drive-bachata"])(
    "uploads to selected Drive parent %s and confirms the final size",
    async (folderId) => {
      const request = vi
        .fn()
        .mockResolvedValueOnce(response({ ids: ["reserved"] }))
        .mockResolvedValueOnce(response({}, 404))
        .mockResolvedValueOnce(
          response(null, 200, {
            Location:
              "https://www.googleapis.com/upload/drive/v3/files?upload_id=one",
          }),
        )
        .mockResolvedValueOnce(response(null, 308))
        .mockResolvedValueOnce(response({ id: "reserved" }))
        .mockResolvedValueOnce(
          response({
            id: "reserved",
            name: "Footwork.mp4",
            mimeType: "video/mp4",
            size: "10",
            capabilities: { canDownload: true },
          }),
        );
      const states: PendingUpload[] = [];
      const result = await uploadFile({ ...pending, folderId }, folderId, {
        request,
        token: async () => "token",
        read: async (a, b) => new Blob([new Uint8Array(b - a)]),
        persist: async (j) => {
          states.push(j);
        },
      });
      expect(states[0].fileId).toBe("reserved");
      expect(result.fileId).toBe("reserved");
      expect(states.at(-1)?.status).toBe("ready");
      expect(JSON.parse(request.mock.calls[2][1].body).parents).toEqual([
        folderId,
      ]);
    },
  );
  it("does not re-upload a completed Drive file after the completion response was lost", async () => {
    const request = vi.fn().mockResolvedValue(
      response({
        id: "reserved",
        name: "Move.mp4",
        mimeType: "video/mp4",
        size: "10",
      }),
    );
    await uploadFile(
      { ...pending, fileId: "reserved", status: "interrupted" },
      "folder",
      { request, token: async () => "token", read: vi.fn(), persist: vi.fn() },
    );
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1].method).toBeUndefined();
  });
  it.each(["/Salsa", "/Bachata"])(
    "creates the new Dropbox file inside the selected %s folder",
    async (folderId) => {
      const request = vi
        .fn()
        .mockResolvedValueOnce(
          response({ error_summary: "path/not_found" }, 409),
        )
        .mockResolvedValueOnce(response({ session_id: "new-session" }))
        .mockResolvedValueOnce(response(null))
        .mockResolvedValueOnce(
          response({ ".tag": "file", id: "id:new", name: "new.mp4", size: 10 }),
        );
      await uploadFile(
        { ...pending, provider: "dropbox", folderId, sequenceNumber: 1 },
        folderId,
        {
          request,
          token: async () => "token",
          read: async (a, b) => new Blob([new Uint8Array(b - a)]),
          persist: vi.fn(),
        },
      );
      const commit = JSON.parse(
        request.mock.calls.at(-1)![1].headers["Dropbox-API-Arg"],
      ).commit;
      expect(commit.path).toBe(`${folderId}/${pending.id}-${pending.name}`);
      expect(commit.mode).toBe("add");
    },
  );
  it("resumes Dropbox after a lost acknowledgement without changing its unique destination", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response({ error_summary: "path/not_found" }, 409))
      .mockResolvedValueOnce(
        response(
          { error: { ".tag": "incorrect_offset", correct_offset: 10 } },
          409,
        ),
      )
      .mockResolvedValueOnce(
        response({
          ".tag": "file",
          id: "id:done",
          name: "unique-Move.mp4",
          size: 10,
        }),
      );
    const states: PendingUpload[] = [];
    const result = await uploadFile(
      {
        ...pending,
        provider: "dropbox",
        sessionId: "session",
        path: "/Dance/unique-Move.mp4",
      },
      "/Dance",
      {
        request,
        token: async () => "token",
        read: async (a, b) => new Blob([new Uint8Array(b - a)]),
        persist: async (j) => {
          states.push(j);
        },
      },
    );
    expect(result.fileId).toBe("id:done");
    const commit = JSON.parse(
      request.mock.calls[2][1].headers["Dropbox-API-Arg"],
    ).commit;
    expect(commit).toMatchObject({
      path: "/Dance/unique-Move.mp4",
      mode: "add",
      autorename: false,
      strict_conflict: true,
    });
    expect(states.at(-1)?.status).toBe("ready");
  });
  it("keeps resumable state and never marks an interrupted upload ready", async () => {
    const persist = vi.fn();
    await expect(
      uploadFile({ ...pending, fileId: "reserved" }, "folder", {
        request: vi.fn().mockRejectedValue(new TypeError("Offline")),
        token: async () => "token",
        read: vi.fn(),
        persist,
      }),
    ).rejects.toThrow("Offline");
    expect(persist).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileId: "reserved", status: "interrupted" }),
    );
  });
});

describe("local reminder plan", () => {
  it("moves late-night Saturday reminders to Sunday after quiet hours", () => {
    expect(
      reminderSchedule({ ...defaultReminders(), weekdays: [7], time: "23:15" }),
    ).toEqual([{ id: "bailacue-practice-7", weekday: 1, hour: 8, minute: 0 }]);
  });
  it("keeps early-morning quiet-hour reminders on the same day and removes duplicates", () => {
    expect(
      reminderSchedule({
        ...defaultReminders(),
        weekdays: [2, 2],
        time: "07:00",
      }),
    ).toEqual([{ id: "bailacue-practice-2", weekday: 2, hour: 8, minute: 0 }]);
  });
  it("leaves allowed times unchanged and validates invalid clock values", () => {
    expect(
      reminderSchedule({
        ...defaultReminders(),
        weekdays: [3],
        time: "18:30",
      })[0],
    ).toMatchObject({ weekday: 3, hour: 18, minute: 30 });
    expect(() =>
      reminderSchedule({ ...defaultReminders(), time: "25:00" }),
    ).toThrow(/HH:MM/);
  });
});

it("renames a Dropbox video inside its selected folder without overwrite or ownership transfer", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      response({
        ".tag": "file",
        id: "id:v",
        path_display: "/Dance/Salsa/Turn.mp4",
      }),
    )
    .mockResolvedValueOnce(response({ metadata: { id: "id:v" } }));
  const adapter = new DropboxProvider(async () => "token", request);
  await adapter.renameVideo("id:v", "0001 — Turn.mp4", "/dance/salsa");
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    from_path: "id:v",
    to_path: "/Dance/Salsa/0001 — Turn.mp4",
    autorename: false,
    allow_ownership_transfer: false,
  });
  const denied = vi.fn().mockResolvedValue(
    response({
      ".tag": "file",
      id: "id:v",
      path_display: "/Elsewhere/Turn.mp4",
    }),
  );
  await expect(
    new DropboxProvider(async () => "token", denied).renameVideo(
      "id:v",
      "0001 — Turn.mp4",
      "/Dance/Salsa",
    ),
  ).rejects.toMatchObject({ code: "invalid" });
  expect(denied).toHaveBeenCalledTimes(1);
});
